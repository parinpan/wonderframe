/** What the independent review of M0 broke without any test noticing. Each case here fails if its fix is undone. */
import { chmodSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { COMMANDS } from '../engine/cli/src/commands'
import { providerKey } from '../engine/cli/src/credentials'
import { invocationOf } from '../engine/cli/src/dispatch'
import { fakeProvider } from './fakes/provider'
import { type Sandbox, sandbox } from './support/sandbox'
import { makeDir, removeIn, removeRoot, writeIn } from './support/workdir'

let box: Sandbox
beforeEach(() => {
  box = sandbox('regressions')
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
  ]
  it.each(faults)('are refused for %s', async (_what, code, edit) => {
    change(ASSET, (asset) => void edit(asset))
    expect(await checkOutput()).toContain(code)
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

  it.each([
    ['setup', '--with-key'],
    ['setup', '--exprot', 'x'],
    ['check', '--shoot', 'two'],
    ['doctor', 'extra'],
    ['explain', 'a', 'b'],
  ])('refuses %s %s', async (...argv) => {
    expect(await box.wf(argv)).toBe(1)
    expect(printed()).toContain('WF-E-USAGE')
    expect(existsSync(box.config)).toBe(false)
  })

  it('keeps the name engine for the engine', async () => {
    const make = ['new', 'engine', '--profile', 'fixture-world', '--workflow', 'workflow:fixture-flow']
    expect(await box.wf(make)).toBe(1)
    expect(existsSync(join(box.repo, 'projects/engine'))).toBe(false)
  })
})

describe('an identity is made once and never split', () => {
  const credentials = () => join(box.config, 'credentials.json')

  it('makes no new secret beside a key that has none', async () => {
    await box.wf(['setup'])
    const out = join(box.root.dir, 'wf-export.json')
    await box.wf(['setup', '--export', out], { isTTY: true })
    const secret = read(credentials())
    removeIn(box.root, credentials())
    expect(await box.wf(['setup'])).toBe(1)
    expect(existsSync(credentials())).toBe(false)
    // The same bundle finishes what a stopped import left.
    expect(await box.wf(['setup', '--import', out])).toBe(0)
    expect(JSON.parse(read(credentials())).ownerSecret).toBe(JSON.parse(secret).ownerSecret)
  })

  it('leaves no partial file behind a refusal', async () => {
    await box.wf(['setup'])
    const out = join(box.root.dir, 'wf-export.json')
    await box.wf(['setup', '--export', out], { isTTY: true })
    expect(await box.wf(['setup', '--export', out], { isTTY: true })).toBe(1)
    expect(printed()).toContain('WF-E-EXISTS')
    expect(readdirSync(box.root.dir).filter((name) => name.endsWith('.wf-partial'))).toEqual([])
  })
})

describe('refusals the commands make', () => {
  const budget = ['approve', 'engine', 'budget', '--scope', 'm1', '--cap', '5', '--max-lease', '60']
  const person = { isTTY: true, answer: 'approve budget engine' }
  const ready = async () => {
    await box.wf(['setup'])
    const stored = JSON.parse(read(join(box.config, 'credentials.json')))
    writeIn(box.root, join(box.config, 'credentials.json'), JSON.stringify({ ...stored, keys: { fake: 'k' } }), 0o600)
    box.output.length = 0
  }

  it('records no budget for an account that is not prepaid', async () => {
    await ready()
    const { provider } = fakeProvider()
    provider.balance = async () => ({ usd: 9, prepaid: false, serverTime: new Date(0) })
    expect(await box.wf(budget, { ...person, provider })).toBe(1)
    expect(printed()).toContain('WF-E-BOUND')
  })

  it('refuses a cap of nothing and a scope with a slash before asking', async () => {
    await ready()
    const { provider, calls } = fakeProvider()
    for (const [at, value] of [
      [6, '0'],
      [4, 'm1/x'],
    ] as const) {
      expect(await box.wf(budget.with(at, value), { ...person, provider })).toBe(1)
    }
    expect(box.asked).toEqual([])
    expect(calls).toEqual([])
  })

  it('acknowledges nothing from an incomplete listing', async () => {
    await ready()
    const { provider } = fakeProvider()
    provider.list = async () => ({ incomplete: true }) as never
    const answer = 'approve cold-reconcile engine'
    expect(await box.wf(['approve', 'engine', 'cold-reconcile'], { isTTY: true, answer, provider })).toBe(1)
    expect(printed()).toContain('WF-E-ACK')
  })

  it('reads a key from the environment only on CI', () => {
    const env = { FAKE_API_KEY: 'from-env' }
    expect(providerKey(box.config, env, 'fake', 'FAKE_API_KEY')).toBeUndefined()
    expect(providerKey(box.config, { ...env, CI: 'true' }, 'fake', 'FAKE_API_KEY')).toBe('from-env')
  })

  it.each([
    ['an open configuration folder', (config: string) => chmodSync(config, 0o755)],
    ['an SSH key others can read', (config: string) => chmodSync(join(config, 'ssh/id_ed25519'), 0o644)],
  ])('has doctor fail on %s', async (_what, spoil) => {
    await box.wf(['setup'])
    spoil(box.config)
    expect(await box.wf(['doctor'])).toBe(1)
  })

  it('has check fail on a profile that holds more than choices', async () => {
    writeIn(box.root, fixtures('profiles/fixture-world/extra.json'), '{}')
    expect(await checkOutput()).toContain('may not hold extra.json')
  })

  it('gives no verb the provider factory, and an offline verb no provider at all', () => {
    const context = {
      root: box.repo,
      env: box.env,
      now: () => new Date(),
      provider: async () => Promise.reject(new Error('unused')),
      io: { isTTY: false, out: () => {}, ask: async () => '' },
    }
    for (const command of COMMANDS) {
      const made = invocationOf(command, [], context)
      expect(Object.keys(made.context)).not.toContain('provider')
      expect(Boolean(made.provider), command.verb).toBe(command.class !== 'offline')
    }
  })
})
