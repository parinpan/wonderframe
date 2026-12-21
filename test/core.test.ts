import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  canonicalJson,
  ERRORS,
  type ErrorCode,
  FrameClock,
  type Loaded,
  lookKey,
  parseData,
  planHash,
  resolve,
  valueAt,
  WfError,
} from '@wf/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { declsOf, unitsOf } from '../engine/cli/src/plan'
import { loadProject, type Workspace } from '../engine/cli/src/workspace'
import { compile } from '../engine/core/src/compile'
import { type Sandbox, sandbox } from './support/sandbox'
import { makeDir, removeRoot, writeIn } from './support/workdir'

let box: Sandbox
let workspace: Workspace
beforeAll(async () => {
  box = sandbox('core')
  workspace = await loadProject(box.repo, box.env, 'fixture-film')
})
afterAll(() => removeRoot(box.root))

const changed = (change: (loaded: Loaded) => void): Loaded => {
  const loaded = structuredClone(workspace.loaded)
  change(loaded)
  return loaded
}
const keys = (loaded: Loaded) => {
  const owned = { ...workspace, loaded }
  const plan = compile(loaded)
  const shared = { decls: declsOf(owned), inputs: workspace.inputs }
  return {
    look: plan.shots.map(({ tree }) => lookKey({ tree, ...shared })).join(),
    plan: planHash({ shots: plan.shots, ...shared }, unitsOf(owned, plan)),
  }
}

describe('data', () => {
  it('refuses one key said twice', () => {
    expect(() => parseData('x', '{"a":1,"b":{"a":2},"a":3}')).toThrow('"a" twice')
    expect(parseData('x', '{"a":"{","b":[{"a":1},{"a":2}]}')).toBeTruthy()
    expect(() => parseData('x', '{')).toThrow('WF-E-DATA')
  })
  it('has one text for one value', () => {
    expect(canonicalJson({ b: [1, { d: 2, c: null }], a: undefined })).toBe('{"b":[1,{"c":null,"d":2}]}')
    expect(() => canonicalJson(Number.POSITIVE_INFINITY)).toThrow('WF-E-DATA')
  })
})

describe('time', () => {
  it('is whole frames and a pure function of them', () => {
    const clock = new FrameClock(30)
    expect([clock.at(1), clock.lasting(0), clock.lasting(1.5)]).toEqual([30, 1, 45])
    const track = [
      { frame: 10, value: 1 },
      { frame: 20, value: 3 },
    ]
    expect([0, 10, 15, 20, 99].map((frame) => valueAt(track, (s) => s, frame))).toEqual([1, 1, 2, 3, 3])
  })
})

describe('the resolver and compiler', () => {
  it('compile the fixture film with the stub renderer', () => {
    const plan = compile(workspace.loaded)
    expect([plan.frames, plan.shots.map((shot) => shot.from)]).toEqual([105, [0, 60]])
    expect(unitsOf(workspace, plan).map((unit) => unit.id)).toEqual(['one', 'two'])
  })

  it('says which layer each value came from', () => {
    const size = (shot: string) => resolve(workspace.loaded, shot).parameters['asset:shape/block']?.size
    expect(size('one')?.source.rank).toBe(1)
    expect(size('two')).toMatchObject({ value: 2, source: { rank: 5 } })
    const variant = changed((l) => {
      l.project.variant['asset:shape/block'] = 'big'
    })
    expect(resolve(variant, 'one').parameters['asset:shape/block']?.size).toMatchObject({
      value: 3,
      source: { rank: 2 },
    })
  })

  const refusals: [ErrorCode, string, (loaded: Loaded) => void][] = [
    [
      'WF-E-UNSTATED',
      'a creative setting nobody states',
      (l) => delete l.profile.configure['capability:stub-renderer'],
    ],
    ['WF-E-UNBOUND', 'a required role left empty', (l) => delete l.profile.register['role:renderer']],
    [
      'WF-E-UNDECLARED',
      'an undeclared setting',
      (l) => {
        l.project.configure['capability:stub-renderer'] = { glow: 1 }
      },
    ],
    [
      'WF-E-VALUE',
      'a value out of range',
      (l) => {
        l.project.customize['asset:shape/block.values.size'] = 99
      },
    ],
    [
      'WF-E-AMBIGUOUS',
      'one value written twice',
      (l) => {
        l.project.customize['asset:shape/block.values.size'] = 2
        l.project.customize['asset:shape/block'] = { values: { size: 2 } }
      },
    ],
    [
      'WF-E-UNSUPPORTED',
      'composition, which arrives later',
      (l) => {
        l.project.compose = { a: 'b' } as never
      },
    ],
    [
      'WF-E-AMBIGUOUS',
      'two shots with one name',
      (l) => {
        l.project.shots.push({ ...(l.project.shots[0] as Loaded['project']['shots'][number]) })
      },
    ],
  ]
  it.each(refusals)('refuses with %s: %s', (code, _what, change) => {
    expect(() => compile(changed(change))).toThrow(code)
  })

  it.each([
    ['below the minimum', 'size', 0],
    ['of another type', 'size', 'large'],
    ['that is no colour', 'tint', 'blue'],
  ])('refuses a value %s', (_what, name, value) => {
    const loaded = changed((l) => {
      l.project.customize[`asset:shape/block.values.${name}`] = value
    })
    expect(() => resolve(loaded)).toThrow('WF-E-VALUE')
  })

  it('lets the project win over the profile, in bindings and variants', () => {
    const loaded = changed((l) => {
      l.project.register['role:renderer'] = 'capability:stub-renderer'
      l.profile.variant['asset:shape/block'] = 'big'
      const block = l.assets.get('asset:shape/block') as { variants: Record<string, Record<string, number>> }
      block.variants.small = { size: 0.5 }
      l.project.variant['asset:shape/block'] = 'small'
    })
    const tree = resolve(loaded, 'one')
    expect(tree.bindings['role:renderer']?.source.rank).toBe(4)
    expect(tree.parameters['asset:shape/block']?.size?.value).toBe(0.5)
  })

  it('leaves a quality setting out of the look key, and puts bindings, format and inputs in', () => {
    const tree = resolve(workspace.loaded)
    const decls = declsOf(workspace)
    const inputs = workspace.inputs
    const key = lookKey({ tree, decls, inputs })
    const renderer = tree.settings['capability:stub-renderer'] as NonNullable<(typeof tree.settings)[string]>
    const finer = { ...renderer, samples: { ...(renderer.samples as never as object), value: 4096 } as never }
    expect(lookKey({ tree: { ...tree, settings: { 'capability:stub-renderer': finer } }, decls, inputs })).toBe(key)
    expect(lookKey({ tree: { ...tree, bindings: {} }, decls, inputs })).not.toBe(key)
    expect(lookKey({ tree: { ...tree, format: { ...tree.format, width: 1 } }, decls, inputs })).not.toBe(key)
    expect(lookKey({ tree, decls, inputs: { ...inputs, extra: 'x' } })).not.toBe(key)
  })

  it('changes the look key for a look and only the plan hash for a movement or a quality', () => {
    const before = keys(workspace.loaded)
    const moved = keys(
      changed((l) => {
        l.project.customize['asset:shape/block.values.sway'] = 1
      }),
    )
    const tinted = keys(
      changed((l) => {
        l.project.customize['asset:shape/block.values.tint'] = '#000000'
      }),
    )
    expect([moved.look === before.look, moved.plan === before.plan]).toEqual([true, false])
    expect(tinted.look).not.toBe(before.look)
  })
})

describe('errors', () => {
  it('always say what failed, what is safe, what is missing, what it cost and what next', () => {
    for (const code of Object.keys(ERRORS) as ErrorCode[]) {
      const fields = new WfError(code, 'x').fields()
      expect(Object.keys(fields)).toEqual(['code', 'failed', 'storedAndVerified', 'missing', 'spentUsd', 'next'])
      expect(fields.next.length, code).toBeGreaterThan(10)
    }
  })
})

describe('ids and creative settings, planted in a copy of the fixtures', () => {
  const asset = 'test/fixtures/library/assets/shape/block/asset.json'
  // biome-ignore lint/suspicious/noExplicitAny: a manifest being broken on purpose.
  const plant = async (file: string, change: (data: Record<string, any>) => void) => {
    const planted = sandbox('planted')
    try {
      const path = join(planted.repo, file)
      const data = JSON.parse(readFileSync(join(planted.repo, asset), 'utf8'))
      change(data)
      if (file !== asset) makeFolders(planted, dirname(file))
      writeIn(planted.root, path, JSON.stringify(data))
      await planted.wf(['check', 'fixture-film'])
      return planted.output.join('\n')
    } finally {
      removeRoot(planted.root)
    }
  }

  it('refuses an id that does not match its folder', async () => {
    const output = await plant(asset, (data) => {
      data.id = 'asset:shape/other'
    })
    expect(output).toContain('calls itself asset:shape/other')
  })

  it('refuses a local resource that takes a library id', async () => {
    const local = 'test/fixtures/projects/fixture-film/local/shape/block/asset.json'
    expect(await plant(local, () => {})).toContain('WF-E-AMBIGUOUS')
  })

  it('refuses a creative setting that has a default', async () => {
    const output = await plant(asset, (data) => {
      data.parameters.tint.default = '#ffffff'
    })
    expect(output).toContain('WF-E-DATA')
    expect(output).toContain('creative')
  })
})

function makeFolders(box: Sandbox, dir: string): void {
  let at = box.repo
  for (const part of dir.split('/')) {
    at = join(at, part)
    if (!existsSync(at)) makeDir(box.root, at)
  }
}
