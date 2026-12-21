/** Loading a project: what its approvals and keys cover, and every manifest or choice that is refused. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { type Sandbox, sandbox } from './support/sandbox'
import { linkIn, makeDir, removeIn, removeRoot, writeIn } from './support/workdir'

let box: Sandbox
beforeEach(() => {
  box = sandbox('loading')
})
afterEach(() => removeRoot(box.root))

// biome-ignore lint/suspicious/noExplicitAny: manifests being changed and broken on purpose.
type Data = Record<string, any>
const read = (file: string) => readFileSync(file, 'utf8')
const fixtures = (path: string) => join(box.repo, 'test/fixtures', path)
const change = (path: string, edit: (data: Data) => void) => {
  const data = JSON.parse(read(fixtures(path)))
  edit(data)
  writeIn(box.root, fixtures(path), JSON.stringify(data))
}
const PROJECT = 'projects/fixture-film/project.json'
const PROFILE = 'profiles/fixture-world/profile.json'
const WORKFLOW = 'library/workflows/fixture-flow/workflow.json'
const ASSET = 'library/assets/shape/block/asset.json'
const printed = () => box.output.join('\n')
const checkOutput = async () => {
  box.output.length = 0
  await box.wf(['check', 'fixture-film'])
  return printed()
}
const folder = (path: string) => {
  let at = box.repo
  for (const part of path.split('/')) {
    at = join(at, part)
    if (!existsSync(at)) makeDir(box.root, at)
  }
  return at
}

/** The project at the root, where approvals are recorded, and the plan hash the owner is shown. */
async function planShown(edit: (project: Data) => void = () => {}): Promise<string> {
  const project = JSON.parse(read(fixtures(PROJECT)))
  edit(project)
  writeIn(box.root, join(folder('projects/fixture-film'), 'project.json'), JSON.stringify(project))
  box.output.length = 0
  await box.wf(['approve', 'fixture-film', 'plan'], { isTTY: true, answer: 'no', env: { WF_FIXTURES: '1' } })
  return /plan ([0-9a-f]{64})/.exec(printed())?.[1] as string
}

describe('what an approval and a look cover', () => {
  it('includes every shot, not only the first', async () => {
    const before = await planShown()
    expect(before).toBeTruthy()
    const moved = await planShown((p) => {
      p.shots[1].customize['asset:shape/block.values.sway'] = 5
    })
    expect(moved).not.toBe(before)
    // `planShown` writes the project at the root, which is the one `check` then reads.
    const look = async (tint: string) => {
      await planShown((p) => {
        p.shots[1].customize['asset:shape/block.values.tint'] = tint
      })
      return checkOutput()
    }
    expect(await look('#000000')).not.toBe(await look('#ffffff'))
  })

  it('covers the bound capability code and nothing that is not bound', async () => {
    const before = await checkOutput()
    const spare = folder('test/fixtures/library/assets/shape/spare')
    writeIn(box.root, join(spare, 'asset.json'), '{"id":"asset:shape/spare","category":"shape"}')
    expect(await checkOutput()).toBe(before)
    // What a file manager leaves there changes nothing.
    writeIn(box.root, fixtures('library/capabilities/stub-renderer/.DS_Store'), 'x')
    expect(await checkOutput()).toBe(before)
    const code = fixtures('library/capabilities/stub-renderer/index.ts')
    writeIn(box.root, code, `${read(code)}// a change\n`)
    expect(await checkOutput()).not.toBe(before)
  })
})

describe('manifests', () => {
  const faults: [string, string, (asset: Data) => void][] = [
    ['an entry that is not a declared file', 'WF-E-DATA', (a) => (a.build.entry = 'other.txt')],
    ['a build file outside the folder', 'WF-E-DATA', (a) => a.build.files.push('../../x.txt')],
    ['an absolute build file', 'WF-E-DATA', (a) => a.build.files.push('/etc/hosts')],
    ['a build file that is not there', 'WF-E-DATA', (a) => a.build.files.push('gone.txt')],
    ['another category than the id', 'WF-E-DATA', (a) => (a.category = 'other')],
    ['a builder that does not exist', 'WF-E-UNKNOWN-ID', (a) => (a.build.capability = 'capability:none')],
    ['an id that does not match its folder', 'calls itself asset:shape/other', (a) => (a.id = 'asset:shape/other')],
    [
      'a creative setting with a default',
      'a creative setting has no default',
      (a) => (a.parameters.tint.default = '#fff'),
    ],
  ]
  it.each(faults)('are refused for %s', async (_what, code, edit) => {
    change(ASSET, (asset) => void edit(asset))
    expect(await checkOutput()).toContain(code)
  })

  it('are refused when a local resource takes a library id', async () => {
    const local = folder('test/fixtures/projects/fixture-film/local/shape/block')
    writeIn(box.root, join(local, 'asset.json'), read(fixtures(ASSET)))
    expect(await checkOutput()).toContain('WF-E-AMBIGUOUS')
  })

  it('are refused for a build file that is a link leading outside the folder', async () => {
    const block = fixtures('library/assets/shape/block')
    linkIn(box.root, join(block, 'outside.txt'), fixtures(PROFILE))
    change(ASSET, (asset) => asset.build.files.push('outside.txt'))
    expect(await checkOutput()).toContain('WF-E-DATA')
  })

  it('are reported, not called a defect, when missing', async () => {
    removeIn(box.root, fixtures(PROFILE))
    expect(await checkOutput()).toContain('WF-E-DATA')
  })
})

describe('no choice is dropped silently', () => {
  const unbound = 'asset:shape/spare'
  beforeEach(() => {
    const spare = folder('test/fixtures/library/assets/shape/spare')
    const manifest = {
      id: unbound,
      category: 'shape',
      parameters: { size: { type: 'number', default: 1, affects: 'look' } },
      variants: { big: { size: 2 } },
    }
    writeIn(box.root, join(spare, 'asset.json'), JSON.stringify(manifest))
  })

  it.each([
    ['a value', (p: Data) => (p.customize[`${unbound}.values.size`] = 3)],
    ['a variant', (p: Data) => (p.variant[unbound] = 'big')],
  ])('refuses %s from a project for what it does not bind', async (_what, edit) => {
    change(PROJECT, (project) => void edit(project))
    expect(await checkOutput()).toContain('WF-E-UNDECLARED')
  })

  it('reports the same from a profile', async () => {
    change(PROFILE, (p) => {
      p.customize[`${unbound}.values.size`] = 3
    })
    expect(await box.wf(['explain', 'fixture-film'])).toBe(0)
    expect(printed()).toContain(`unused: ${unbound}`)
  })

  it('refuses a variant that only an object would have', async () => {
    change(PROJECT, (p) => {
      p.variant['asset:shape/block'] = 'constructor'
    })
    expect(await checkOutput()).toContain('WF-E-UNKNOWN-ID')
  })

  it('binds a role only to a capability that provides it', async () => {
    change(WORKFLOW, (w) => {
      w.roles['role:renderer'].provides = 'narrator'
    })
    expect(await checkOutput()).toContain('does not provide narrator')
    change(WORKFLOW, (w) => delete w.roles['role:renderer'].provides)
    expect(await checkOutput()).toContain('WF-E-DATA')
  })
})
