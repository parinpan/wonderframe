/** M0 criteria 2, 8 and 9: the commands, over disposable per-user folders, with a scripted person and a fake account. */
import { chmodSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { type Ack, checkAck } from '@wf/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMMANDS } from '../engine/cli/src/commands'
import { providerKey } from '../engine/cli/src/credentials'
import { invocationOf, readOnly } from '../engine/cli/src/dispatch'
import { fakeProvider, READ_CALLS } from './fakes/provider'
import { imports } from './support/lex'
import { REPO, type Sandbox, sandbox } from './support/sandbox'
import { initRepository, makeDir, removeIn, removeRoot, writeIn } from './support/workdir'

let box: Sandbox
beforeEach(() => {
  box = sandbox('commands')
})
afterEach(() => removeRoot(box.root))

const printed = () => box.output.join('\n')
const failure = () => JSON.parse(box.output.at(-1) as string)
const credentials = () => join(box.config, 'credentials.json')
const read = (file: string) => readFileSync(file, 'utf8')
const mode = (file: string) => statSync(file).mode & 0o777

/** Set up, with a sentinel provider key as if the owner had stored one. */
async function setUpWithKey(): Promise<{ secret: string; key: string }> {
  await box.wf(['setup'])
  const key = 'SENTINEL-PROVIDER-KEY-do-not-print'
  const stored = JSON.parse(read(credentials()))
  writeIn(box.root, credentials(), JSON.stringify({ ...stored, keys: { fake: key } }), 0o600)
  box.output.length = 0
  return { secret: stored.ownerSecret, key }
}

const terminal = (answer: string, fake = fakeProvider()) => ({ isTTY: true, answer, provider: fake.provider })

describe('setup and doctor', () => {
  it('make the folders and secrets from nothing, with no prompt and no provider', async () => {
    expect(await box.wf(['setup'])).toBe(0)
    expect(mode(box.config)).toBe(0o700)
    expect(mode(credentials())).toBe(0o600)
    expect(mode(join(box.config, 'ssh/id_ed25519'))).toBe(0o600)
    expect(box.asked).toEqual([])
    expect(await box.wf(['doctor'])).toBe(0)
    expect(printed()).toContain('remote work: not set up')
  })

  it('never replace a secret', async () => {
    await box.wf(['setup'])
    const before = [read(credentials()), read(join(box.config, 'ssh/id_ed25519'))]
    expect(await box.wf(['setup'])).toBe(0)
    expect([read(credentials()), read(join(box.config, 'ssh/id_ed25519'))]).toEqual(before)
  })

  it('say what is in the way of the SSH key, and finish once it is gone', async () => {
    await box.wf(['setup'])
    const [key, stray] = [join(box.config, 'ssh/id_ed25519'), join(box.config, 'ssh/known_hosts')]
    removeIn(box.root, key)
    writeIn(box.root, stray, '')
    expect(await box.wf(['setup'])).toBe(1)
    expect(failure().failed).toContain('known_hosts')
    // No draft, which would hold a key, is left behind.
    expect(readdirSync(box.config).filter((name) => name.endsWith('.wf-partial'))).toEqual([])
    removeIn(box.root, stray)
    removeIn(box.root, `${key}.pub`)
    expect(await box.wf(['setup'])).toBe(0)
  })

  it('refuse credentials that others can read', async () => {
    await box.wf(['setup'])
    chmodSync(credentials(), 0o644)
    expect(await box.wf(['doctor'])).toBe(1)
    expect(failure().code).toBe('WF-E-INSECURE-FILE')
  })

  it('refuse a state folder inside a repository, and a configuration folder of another name', async () => {
    const decoy = initRepository(box.root, join(box.root.dir, 'decoy'))
    expect(await box.wf(['setup'], { env: { WF_HOME: join(decoy, 'wf-home') } })).toBe(1)
    expect(failure().code).toBe('WF-E-PATH-REFUSED')
    expect(await box.wf(['setup'], { env: { WF_CONFIG_DIR: join(box.root.dir, 'elsewhere') } })).toBe(1)
    expect(failure().code).toBe('WF-E-PATH-REFUSED')
    expect(existsSync(join(decoy, 'wf-home'))).toBe(false)
  })

  it('export only for a person, outside any repository, without keys unless asked', async () => {
    const { key } = await setUpWithKey()
    const out = join(box.root.dir, 'wf-export.json')
    expect(await box.wf(['setup', '--export', out])).toBe(1)
    expect(failure().code).toBe('WF-E-NO-TTY')
    expect(
      await box.wf(
        ['setup', '--export', join(initRepository(box.root, join(box.root.dir, 'decoy')), 'wf-export.json')],
        { isTTY: true },
      ),
    ).toBe(1)
    expect(failure().code).toBe('WF-E-PATH-REFUSED')
    expect(await box.wf(['setup', '--export', out], { isTTY: true })).toBe(0)
    expect(mode(out)).toBe(0o600)
    expect(read(out)).not.toContain(key)
  })

  it('import on a second machine, and never over an existing secret', async () => {
    await box.wf(['setup'])
    const out = join(box.root.dir, 'wf-export.json')
    await box.wf(['setup', '--export', out], { isTTY: true })
    const secret = read(credentials())
    const other = makeDir(box.root, join(box.root.dir, 'wf-validation-other'))
    const elsewhere = { WF_CONFIG_DIR: join(other, 'config') }
    await box.wf(['setup'], { env: elsewhere })
    const own = read(join(other, 'config/credentials.json'))
    expect(await box.wf(['setup', '--import', out], { env: elsewhere })).toBe(1)
    expect(failure().code).toBe('WF-E-EXISTS')
    expect(read(join(other, 'config/credentials.json'))).toBe(own)
    const second = makeDir(box.root, join(box.root.dir, 'wf-validation-second'))
    const env = { WF_CONFIG_DIR: join(second, 'config') }
    expect(await box.wf(['setup', '--import', out], { env })).toBe(0)
    expect(read(join(second, 'config/credentials.json'))).toBe(secret)
    expect(read(join(second, 'config/machine-id'))).not.toBe(read(join(box.config, 'machine-id')))
  })

  it('print no secret', async () => {
    const { secret, key } = await setUpWithKey()
    const fake = fakeProvider()
    await box.wf(['doctor'], { provider: fake.provider })
    await box.wf(['setup'])
    await box.wf(
      ['approve', 'engine', 'budget', '--scope', 'x', '--cap', '5', '--max-lease', '60'],
      terminal('no', fake),
    )
    const sshLine = read(join(box.config, 'ssh/id_ed25519')).split('\n')[1] as string
    for (const sentinel of [secret, key, sshLine]) expect(printed()).not.toContain(sentinel)
  })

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

  it('has doctor name a missing SSH key, and each missing tool', async () => {
    await box.wf(['setup'])
    removeIn(box.root, join(box.config, 'ssh/id_ed25519'))
    expect(await box.wf(['doctor'])).toBe(1)
    expect(failure().failed).toContain('the SSH key is missing')
    vi.stubEnv('PATH', box.root.dir)
    try {
      expect(await box.wf(['doctor'])).toBe(1)
      for (const tool of ['git', 'ssh', 'ssh-keygen', 'tar'])
        expect(failure().failed).toContain(`${tool} is not installed`)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('new, check and explain', () => {
  it('compile the fixture film and say where each value came from', async () => {
    expect(await box.wf(['check'])).toBe(0)
    expect(printed()).toContain('fixture-film: 2 shots, 105 frames, 2 work units')
    expect(await box.wf(['explain', 'fixture-film', '--shot', 'two'])).toBe(0)
    expect(printed()).toContain('asset:shape/block.size = 2  [5 shot:')
  })

  it('make a project that chooses nothing, and overwrite none', async () => {
    const make = ['new', 'mine', '--profile', 'fixture-world', '--workflow', 'workflow:fixture-flow']
    expect(await box.wf(['new', 'mine'])).toBe(1)
    expect(await box.wf(make)).toBe(0)
    expect(JSON.parse(read(join(box.repo, 'projects/mine/project.json'))).register).toEqual({})
    expect(await box.wf(make)).toBe(1)
    expect(failure().code).toBe('WF-E-EXISTS')
  })

  it('see fixtures only when asked to', async () => {
    expect(await box.wf(['check', 'fixture-film'], { env: { WF_FIXTURES: '0' } })).toBe(1)
    expect(failure().code).toBe('WF-E-UNKNOWN-ID')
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

  it('has check fail on a profile that holds more than choices', async () => {
    writeIn(box.root, join(box.repo, 'test/fixtures/profiles/fixture-world/extra.json'), '{}')
    expect(await box.wf(['check'])).toBe(1)
    expect(printed()).toContain('may not hold extra.json')
  })
})

const APPROVALS: [string, string, string[]][] = [
  ['fixture-film', 'plan', []],
  ['engine', 'budget', ['--scope', 'm1', '--cap', '20', '--max-lease', '60', '--creates-per-day', '3']],
  ['engine', 'upload', ['--data', 'fixtures', '--destination', 'pod']],
  ['engine', 'download', ['--name', 'x', '--source', 'y', '--size', '1 MB']],
  ['engine', 'destructive', ['--what', 'a test folder']],
  ['engine', 'experiment', ['--id', 'X1', '--residual', 'none']],
]
const file = (subject: string) =>
  join(box.repo, subject === 'engine' ? 'approvals.json' : `projects/${subject}/approvals.json`)

describe('approve', () => {
  it.each(APPROVALS)('records %s %s with the typed words and what was shown', async (subject, kind, options) => {
    await box.wf(['setup'])
    await setKey()
    const fake = fakeProvider()
    // The fixture project lives under test/fixtures; approvals are recorded for projects at the root.
    if (subject !== 'engine') await copyProject()
    const words = `approve ${kind} ${subject}`
    expect(await box.wf(['approve', subject, kind, ...options], terminal(words, fake))).toBe(0)
    const [entry] = JSON.parse(read(file(subject))).approvals
    expect(entry).toMatchObject({ kind, subject, words, shownSha256: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(fake.calls).toEqual(kind === 'budget' ? ['balance'] : [])
    if (kind === 'budget') {
      expect(entry.budget).toEqual({
        scope: 'm1',
        capCents: 2000,
        ceilingCents: 4218,
        maxLeaseMinutes: 60,
        createsPerDay: 3,
      })
    }
  })

  it.each(APPROVALS.filter(([, kind]) => ['budget', 'destructive'].includes(kind)))(
    'records nothing for %s %s without a person or the words',
    async (subject, kind, options) => {
      await setUpWithKey()
      if (subject !== 'engine') await copyProject()
      expect(await box.wf(['approve', subject, kind, ...options])).toBe(1)
      expect(failure().code).toBe('WF-E-NO-TTY')
      expect(await box.wf(['approve', subject, kind, ...options], terminal('yes'))).toBe(1)
      expect(failure().code).toBe('WF-E-NOT-CONFIRMED')
      expect(existsSync(file(subject))).toBe(false)
    },
  )

  it('refuses every creative kind until M2', async () => {
    for (const kind of ['look', 'draft', 'final', 'narration', 'likeness']) {
      expect(await box.wf(['approve', 'fixture-film', kind], terminal(''))).toBe(1)
      expect(failure().code, kind).toBe('WF-E-APPROVAL-KIND')
    }
  })

  it('acknowledges a listing for this machine, this listing, once and for 30 minutes', async () => {
    await box.wf(['setup'])
    await setKey()
    const fake = fakeProvider()
    const words = 'approve cold-reconcile engine'
    expect(await box.wf(['approve', 'engine', 'cold-reconcile'], terminal(words, fake))).toBe(0)
    expect(fake.calls).toEqual(['list'])
    const ack: Ack = JSON.parse(read(join(box.env.WF_HOME as string, 'state/cold-reconcile-ack.json')))
    const now = { machineId: ack.machineId, listingSha256: ack.listingSha256, time: new Date(ack.issuedAt) }
    const later = (ms: number) => new Date(now.time.getTime() + ms)
    expect(() => checkAck(ack, now)).not.toThrow()
    expect(() => checkAck(ack, { ...now, time: later(30 * 60_000) })).not.toThrow()
    expect(() => checkAck(ack, { ...now, time: later(30 * 60_000 + 1) })).toThrow('30 minutes')
    expect(() => checkAck(ack, { ...now, machineId: 'other' })).toThrow('another machine')
    expect(() => checkAck(ack, { ...now, listingSha256: '0'.repeat(64) })).toThrow('listing has changed')
    expect(() => checkAck({ ...ack, used: true }, now)).toThrow('already used')
  })

  it('needs a key only where it reads the provider', async () => {
    await box.wf(['setup'])
    expect(
      await box.wf(['approve', 'engine', 'destructive', '--what', 'x'], terminal('approve destructive engine')),
    ).toBe(0)
    const budget = ['approve', 'engine', 'budget', '--scope', 'x', '--cap', '5', '--max-lease', '60']
    expect(await box.wf(budget, terminal('approve budget engine'))).toBe(1)
    expect(failure().code).toBe('WF-E-NO-CREDENTIAL')
  })

  const budget = ['approve', 'engine', 'budget', '--scope', 'm1', '--cap', '5', '--max-lease', '60']
  const person = { isTTY: true, answer: 'approve budget engine' }

  it('records no budget for an account that is not prepaid', async () => {
    await setUpWithKey()
    const { provider } = fakeProvider()
    provider.balance = async () => ({ usd: 9, prepaid: false, serverTime: new Date(0) })
    expect(await box.wf(budget, { ...person, provider })).toBe(1)
    expect(printed()).toContain('WF-E-BOUND')
  })

  it('refuses a cap of nothing and a scope with a slash before asking', async () => {
    await setUpWithKey()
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
    await setUpWithKey()
    const { provider } = fakeProvider()
    provider.list = async () => ({ incomplete: true }) as never
    const answer = 'approve cold-reconcile engine'
    expect(await box.wf(['approve', 'engine', 'cold-reconcile'], { isTTY: true, answer, provider })).toBe(1)
    expect(printed()).toContain('WF-E-ACK')
  })
})

async function setKey(): Promise<void> {
  const stored = JSON.parse(read(credentials()))
  writeIn(box.root, credentials(), JSON.stringify({ ...stored, keys: { fake: 'k' } }), 0o600)
}

async function copyProject(): Promise<void> {
  const projects = join(box.repo, 'projects')
  if (existsSync(join(projects, 'fixture-film'))) return
  makeDir(box.root, projects)
  makeDir(box.root, join(projects, 'fixture-film'))
  const from = join(box.repo, 'test/fixtures/projects/fixture-film/project.json')
  writeIn(box.root, join(projects, 'fixture-film/project.json'), read(from))
}

describe('capabilities follow the command class', () => {
  const reaches = (handed: object) => Object.keys(handed).filter((name) => !['id', 'deployReserveUsd'].includes(name))

  it('hands a read command only the read methods', () => {
    const { provider } = fakeProvider()
    expect(reaches(readOnly(provider)).sort()).toEqual([...READ_CALLS].sort())
    // Planted: handing the provider over whole would reach what changes pods.
    expect(reaches(provider)).toContain('terminate')
    expect(reaches(provider)).toContain('create')
  })

  it('loads each command only when it runs', () => {
    const dispatch = read(join(REPO, 'engine/cli/src/dispatch.ts'))
    const verbs = imports(dispatch).filter(({ from }) => from.startsWith('./verbs/'))
    expect(verbs.every(({ dynamic }) => dynamic)).toBe(true)
    expect(verbs).toHaveLength(COMMANDS.length)
    expect(readdirSync(join(REPO, 'engine/cli/src/verbs'))).toHaveLength(COMMANDS.length)
  })

  it('refuses a command that does not exist, with every field', async () => {
    expect(await box.wf(['publish'])).toBe(1)
    expect(Object.keys(failure())).toEqual(['code', 'failed', 'storedAndVerified', 'missing', 'spentUsd', 'next'])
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
