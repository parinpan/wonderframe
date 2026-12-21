/** M0 criterion 10: the fixtures validate against the pinned schema and map as expected; the plants are caught. */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type ColdFacts,
  type Images,
  imageAllows,
  mayCreate,
  type Owner,
  ownershipOf,
  type PodView,
  type Purpose,
  podTag,
} from '@wf/core'
import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import { describe, expect, it } from 'vitest'
import { checkCreate } from '../infra/runpod/create'
import { SCHEMA_SHA256 } from '../infra/runpod/index'
import {
  hasMarkers,
  listingState,
  mapBalance,
  mapBilled,
  mapCreate,
  mapCredential,
  mapDelete,
  mapPod,
} from '../infra/runpod/map'
import { classify, isLate, type PlacementConfig } from '../infra/runpod/placement'
import { REPO } from './support/sandbox'

// biome-ignore lint/suspicious/noExplicitAny: fixtures are JSON of many shapes.
type Json = any

const dir = join(REPO, 'infra/runpod')
const schemaText = readFileSync(join(dir, 'schema/openapi-v2.json'), 'utf8')
const doc: Json = JSON.parse(schemaText)
const fixtures = new Map<string, Json>(
  readdirSync(join(dir, 'fixtures'))
    .sort()
    .map((file) => {
      const fixture = JSON.parse(readFileSync(join(dir, 'fixtures', file), 'utf8'))
      return [fixture.fixture.id, fixture]
    }),
)

const ajv = new Ajv2020({ strict: false, allErrors: false, validateSchema: false })
addFormats.default(ajv)
ajv.addSchema(doc, 'api')
const pointer = (...parts: string[]) =>
  `api#/${parts.map((part) => encodeURIComponent(part.replaceAll('~', '~0').replaceAll('/', '~1'))).join('/')}`

const CONFIG: PlacementConfig = {
  gpuId: 'NVIDIA GeForce RTX 5090',
  gpuCount: 1,
  cloud: 'SECURE',
  minCuda: '12.9',
  dataCenterIds: ['EU-CZ-1', 'EU-FR-1', 'EU-NL-1', 'EU-RO-1', 'EU-SE-1', 'EUR-IS-1', 'EUR-IS-2', 'EUR-NO-1'],
  ceilingUsdPerHour: 1.39,
  deadlineMinutes: 15,
}
const owner: Owner = {
  secret: Buffer.from('wf-fixture-owner-secret-not-real'),
  publicKey: 'ssh-ed25519 AAAAFIXTUREFIXTUREFIXTUREFIXTUREFIXTUREFIXTURE wf-fixture',
}
const repository = 'ghcr.io/OWNER/wf-worker'
const digest = (pair: string) => `@sha256:${pair.repeat(32)}`
const images: Images = {
  [repository + digest('a1')]: 'qualified',
  [repository + digest('b2')]: 'candidate',
  [repository + digest('c3')]: 'rejected',
  [`${repository}-public${digest('d4')}`]: 'qualified',
}

/** The rules under test. A plant replaces one with the defect it stands for. */
const real = { classify, ownershipOf, checkCreate, listingState, mayCreate, images, imageAllows, mapPod }
type Rules = typeof real

const declared = (op: Json, status: number) => {
  const found = op.responses[String(status)]
  return {
    declared: found !== undefined,
    response: found ?? op.responses.default,
    key: found ? String(status) : 'default',
  }
}

/** Validates a body against the schema the operation declares for its status. */
function validate(fixture: Json): { valid: boolean; declared: boolean; errors: string } {
  const { kind, method, path, status, contentType } = fixture.fixture
  const op = doc.paths[path][method.toLowerCase()]
  const base = ['paths', path, method.toLowerCase()]
  let target: string[]
  let isDeclared = true
  if (kind === 'request') target = [...base, 'requestBody', 'content', 'application/json', 'schema']
  else {
    const found = declared(op, status)
    isDeclared = found.declared
    const ref: string | undefined = found.response.$ref
    const response = ref
      ? ref
          .slice(2)
          .split('/')
          .reduce((node: Json, part) => node[part], doc)
      : found.response
    if (!response.content) return { valid: fixture.body === null, declared: isDeclared, errors: 'a body where none is' }
    if (!response.content[contentType]) return { valid: false, declared: isDeclared, errors: `no ${contentType}` }
    const at = ref ? ref.slice(2).split('/') : [...base, 'responses', found.key]
    target = [...at, 'content', contentType, 'schema']
  }
  const check = ajv.compile({ $ref: pointer(...target) })
  return { valid: check(fixture.body) as boolean, declared: isDeclared, errors: ajv.errorsText(check.errors) }
}

const ADVICE: Record<number, string> = {
  400: 'next-candidate',
  402: 'stop-all-candidates',
  403: 'skip-candidate',
  422: 'fix-request-never-retry',
  429: 'back-off-retry-after',
}
const stamp = (date: Date) => date.toISOString().replace('.000Z', 'Z')

function podOutcome(fixture: Json, rules: Rules): Json {
  const { context } = fixture.fixture
  const body = fixture.body
  const pod = rules.mapPod(body)
  const at = new Date(context.observedAt)
  const prior = context.prior ? rules.mapPod(fixtures.get(context.prior).body) : undefined
  const { state, verdicts } = rules.classify(pod, CONFIG, { observedAt: at, prior, inPod: context.inPod })
  const owned = rules.ownershipOf(pod, owner)
  const fields = (wanted: string) =>
    Object.keys(verdicts)
      .filter((field) => verdicts[field] === wanted)
      .sort()
  const overridden =
    pod.config.args !== '' ||
    [pod.config.cmd, pod.config.entrypoint].some((seen) => seen.kind === 'value' && seen.value.length > 0)
  return {
    lifecycle: pod.state,
    sshDirect: pod.ssh && pod.ssh !== 'not-in-listing' ? [pod.ssh.host, pod.ssh.port] : null,
    commandOverride: overridden,
    locked: pod.locked,
    leaseEffective: !pod.locked && pod.stopAt !== null,
    lastExitCode: pod.faultEvidence.lastExitCode,
    stopAt: body.stopAt,
    templateField: body.template,
    ...owned,
    ...(owned.ownership === 'owned' && {
      leaseEnd: stamp(owned.leaseEnd),
      imageUse: rules.imageAllows(rules.images, pod.config.image, owned.purpose) ? 'allowed' : 'no-new-jobs',
    }),
    ...(pod.state === 'starting' && { bringUp: isLate(pod, CONFIG, at) ? 'late' : 'waiting' }),
    ...(pod.state !== 'gone' && { placement: state }),
    mismatchFields: fields('mismatch'),
    contradictoryFields: fields('contradictory'),
  }
}

function listed(fixture: Json, rules: Rules): Json {
  const pods = fixture.body.pods.map((body: Json) => {
    const pod = rules.mapPod(body, 'listing')
    const at = new Date(fixture.fixture.context.observedAt ?? body.createdAt)
    return {
      id: pod.id,
      lifecycle: pod.state,
      wfMarkers: hasMarkers(pod),
      sshDirect: null,
      ...(hasMarkers(pod) && { placement: rules.classify(pod, CONFIG, { observedAt: at }).state }),
    }
  })
  return { listing: rules.listingState(fixture.body), pods }
}

const RESPONSES: Record<string, (fixture: Json, rules: Rules) => Json> = {
  'GET /v2/pods': listed,
  'GET /v2/billing/balance': ({ body }) => {
    const balance = mapBalance(body)
    return { balanceUsd: balance.usd, hardStop: balance.prepaid }
  },
  'GET /v2/account/limits': ({ body }) => ({
    spendRateCurrent: body.spendRate.current,
    spendRateLimit: body.spendRate.limit,
  }),
  'GET /v2/billing/pods': ({ body }) => ({ billed: mapBilled(body) }),
  'GET /v2/registries': ({ body }) => ({ registryIds: body.registries.map((each: Json) => each.id) }),
  'GET /v2/registries/{id}': ({ fixture }) => ({ credential: mapCredential(fixture.status) }),
  'DELETE /v2/pods/{id}': ({ fixture }) => ({ deleteResult: mapDelete(fixture.status) }),
}

function createOutcome(fixture: Json, valid: boolean, body: Json): Json {
  const { status } = fixture.fixture
  const outcome = mapCreate(status, body, valid)
  const ledger = { created: 'OWNED', refused: 'REFUSED', unresolved: 'UNRESOLVED' }[outcome.kind]
  const retry = fixture.headers['Retry-After']
  return {
    outcome: outcome.kind,
    ledger,
    docAdvice: ADVICE[status],
    ...(status === 409 && { conflictCode: body.code ?? null }),
    ...(status === 429 && { retryAfterSeconds: /^\d+$/.test(retry ?? '') ? Number(retry) : null }),
    ...(status === 202 && { contractAnomaly: 'queued-without-queue' }),
  }
}

function adapterVerdict(fixture: Json, rules: Rules): string {
  const expiresAt = new Date(fixture.fixture.context.credentialExpiresAt ?? '2027-06-01T00:00:00Z')
  const verdict = rules.checkCreate(fixture.body, {
    images: rules.images,
    privateRepositories: [repository],
    credentials: { regfx0001: { expiresAt } },
    dataCenterIds: CONFIG.dataCenterIds,
    gpuId: CONFIG.gpuId,
    diskGb: 40,
    minCuda: CONFIG.minCuda,
  })
  return verdict === 'send' ? 'send' : verdict.refused
}

const POD_OPERATIONS = ['POST /v2/pods', 'GET /v2/pods/{id}', 'PATCH /v2/pods/{id}']

interface Seen {
  operation: string
  valid: boolean
  body: Json
}

/** What the adapter reads from a response. */
function responseOutcome(fixture: Json, { operation, valid, body }: Seen, rules: Rules): Json {
  const { status } = fixture.fixture
  const got: Json = operation === 'POST /v2/pods' ? createOutcome(fixture, valid, body) : {}
  if (POD_OPERATIONS.includes(operation)) {
    if ((status === 200 || status === 201) && valid) Object.assign(got, podOutcome(fixture, rules))
    if (status === 404) got.lifecycle = 'absent'
  }
  const special = RESPONSES[operation]
  if (special && (valid || body === null || status !== 200)) Object.assign(got, special(fixture, rules))
  return got
}

function differences(wanted: Json, got: Json): string[] {
  return Object.entries(wanted).flatMap(([key, value]) => {
    const listed = () => (got.pods ?? []).map((pod: Json, at: number) => pick(pod, (value as Json)[at]))
    const actual = key === 'pods' ? listed() : got[key]
    if (JSON.stringify(actual) === JSON.stringify(value)) return []
    return [`${key}: expected ${JSON.stringify(value)}, got ${JSON.stringify(actual)}`]
  })
}

/** What this adapter makes of a fixture, and every way it differs from what the fixture expects. */
function problems(fixture: Json, rules: Rules): string[] {
  const { kind, method, path, contentType, expect: wanted } = fixture.fixture
  const operation = `${method} ${path}`
  const unparsable = contentType !== null && !/^application\/(problem\+)?json$/.test(contentType)
  const checked = validate(fixture)
  const valid = !unparsable && checked.valid
  const got: Json = { schemaValid: valid, declaredStatus: checked.declared, ...(unparsable && { parse: 'unparsable' }) }
  if (kind === 'response') {
    const seen = { operation, valid, body: unparsable ? null : fixture.body }
    Object.assign(got, responseOutcome(fixture, seen, rules))
  } else if (operation === 'POST /v2/pods' && valid) got.adapter = adapterVerdict(fixture, rules)

  const unexpected = !valid && !unparsable && wanted.schemaValid !== false
  return [...(unexpected ? [`schema: ${checked.errors}`] : []), ...differences(wanted, got)]
}

const pick = (from: Json, like: Json) => Object.fromEntries(Object.keys(like ?? {}).map((key) => [key, from[key]]))

/** A second machine, against a fake account. Times are minutes from the first machine's request. */
function switching(rules: Rules): string[] {
  const late = [20, 60]
  const soon = [1.5, 60]
  const at = (now: number, pod: number[], more: Partial<ColdFacts> = {}) =>
    rules.mayCreate({
      budgetApproved: true,
      ownedPodLive: pod.length > 0 && (pod[0] as number) <= now && now < (pod[1] as number),
      ledger: null,
      minutesSinceFirstListing: now - 0.2,
      maxLeaseMinutes: 60,
      firstUseStated: false,
      ...more,
    })
  const table: [string, string, string][] = [
    ['at once, nothing visible', at(0.2, late), 'WF-E-COLD-RECONCILE'],
    ['two listings later', at(5, late), 'WF-E-COLD-RECONCILE'],
    ['once the late pod shows', at(21, late), 'WF-E-OWNED-POD'],
    ['pod visible within the delay', at(2, soon), 'WF-E-OWNED-POD'],
    ['a whole lease later', at(67, late), 'create'],
    ['with the ledger, unresolved', at(0.2, late, { ledger: ['GONE', 'UNRESOLVED'] }), 'WF-E-UNRESOLVED'],
    ['with the ledger, in flight', at(0.2, late, { ledger: ['SENT'] }), 'WF-E-UNRESOLVED'],
    ['with the ledger, settled', at(0.2, [], { ledger: ['GONE', 'REFUSED'] }), 'create'],
    ['without the budget', at(67, [], { budgetApproved: false }), 'WF-E-NO-BUDGET'],
    ['first use stated', at(5, [], { firstUseStated: true }), 'create'],
    ['LIMIT: first machine still active', at(0.2, late, { ledger: ['GONE'] }), 'create'],
  ]
  return table.filter(([, got, want]) => got !== want).map(([name, got, want]) => `${name}: ${want}, got ${got}`)
}

const pending = () => mapPod(fixtures.get('get-200-pending').body)
const confirmed = () => mapPod(fixtures.get('get-200-confirmed').body)

function boundaries(rules: Rules): string[] {
  const state = (pod: PodView, at: string) => rules.classify(pod, CONFIG, { observedAt: new Date(at) }).state
  const found: [string, string, string][] = [
    ...[
      ['2026-12-21T10:00:00Z', 'PENDING'],
      ['2026-12-21T10:14:59.999Z', 'PENDING'],
      ['2026-12-21T10:15:00Z', 'UNAVAILABLE'],
      ['2026-12-21T10:15:00.001Z', 'UNAVAILABLE'],
    ].map(([at, want]) => [`deadline ${at}`, state(pending(), at as string), want] as [string, string, string]),
    ...[
      ['12.9', 'CONFIRMED-MATCH'],
      ['12.10', 'CONFIRMED-MATCH'],
      ['13.0', 'CONFIRMED-MATCH'],
      ['12.8', 'CONFIRMED-MISMATCH'],
      ['11.99', 'CONFIRMED-MISMATCH'],
      ['12.9.1', 'PENDING'],
    ].map(([cuda, want]) => {
      const pod = confirmed()
      pod.placement.cudaVersion = { kind: 'value', value: cuda as string }
      return [`cuda ${cuda}`, state(pod, '2026-12-21T10:05:00Z'), want] as [string, string, string]
    }),
    ...(
      [
        [1.39, 'CONFIRMED-MATCH'],
        [1.3900001, 'CONFIRMED-MISMATCH'],
        [1.38, 'CONFIRMED-MATCH'],
        [0, 'PENDING'],
      ] as const
    ).map(([cost, want]) => {
      const pod = confirmed()
      pod.usdPerHour = { kind: 'value', value: cost }
      return [`cost ${cost}`, state(pod, '2026-12-21T10:05:00Z'), want] as [string, string, string]
    }),
  ]
  return found.filter(([, got, want]) => got !== want).map(([name, got, want]) => `${name}: ${want}, got ${got}`)
}

/** Every failure of the whole contract under a set of rules and fixtures, by where it showed. */
function failures(rules: Rules, changed: ReadonlyMap<string, Json> = new Map()): string[] {
  const all = [...fixtures.keys()].filter((id) => problems(changed.get(id) ?? fixtures.get(id), rules).length > 0)
  if (boundaries(rules).length > 0) all.push('@boundary')
  if (switching(rules).length > 0) all.push('@switching')
  return all
}

const mutated = (id: string, change: (body: Json) => void) => {
  const copy = structuredClone(fixtures.get(id))
  change(copy.body)
  return new Map([[id, copy]])
}

const unread = <T>(seen: { kind: string; value?: T }, stand: T) =>
  seen.kind === 'null' ? ({ kind: 'value', value: stand } as const) : (seen as { kind: 'value'; value: T })

/** The defects, each with the places that must notice it. */
const PLANTS: [string, string[], Partial<Rules>, ReadonlyMap<string, Json>?][] = [
  [
    'wrong-type',
    ['get-200-confirmed'],
    {},
    mutated('get-200-confirmed', (b) => {
      b.cost = '1.39'
    }),
  ],
  [
    'missing-required',
    ['get-200-pending'],
    {},
    mutated('get-200-pending', (b) => {
      delete b.dataCenterId
    }),
  ],
  [
    'pending-as-mismatch',
    ['get-200-pending', 'create-201-pending'],
    {
      classify: (pod, config, evidence) => {
        const placement = {
          ...pod.placement,
          dataCenterId: unread(pod.placement.dataCenterId, ''),
          cudaVersion: unread(pod.placement.cudaVersion, '0.0'),
        }
        return classify({ ...pod, placement }, config, evidence)
      },
    },
  ],
  [
    'string-cuda',
    ['get-200-cuda-12-10'],
    {
      classify: (pod, config, evidence) => {
        const cuda = pod.placement.cudaVersion
        if (cuda.kind === 'value' && cuda.value < config.minCuda) {
          return { state: 'CONFIRMED-MISMATCH', verdicts: { cudaVersion: 'mismatch' } }
        }
        return classify(pod, config, evidence)
      },
    },
  ],
  [
    'deadline-off-by-one',
    ['@boundary'],
    {
      classify: (pod, config, evidence) =>
        classify(pod, config, { ...evidence, observedAt: new Date(evidence.observedAt.getTime() - 1) }),
    },
  ],
  [
    'v1-request-fields',
    ['req-create-wonderframe'],
    {},
    mutated('req-create-wonderframe', (b) => {
      b.minCudaVersion = b.gpu.minCudaVersion
      b.gpu.gpuTypeId = b.gpu.id
      delete b.gpu.minCudaVersion
      delete b.gpu.id
    }),
  ],
  [
    'unknown-status',
    ['get-200-confirmed'],
    {},
    mutated('get-200-confirmed', (b) => {
      b.status = 'PAUSED'
    }),
  ],
  [
    'never-with-max',
    ['req-create-wonderframe'],
    {},
    mutated('req-create-wonderframe', (b) => {
      b.restarts.max = 3
    }),
  ],
  [
    'null-cloud',
    ['get-200-confirmed'],
    {},
    mutated('get-200-confirmed', (b) => {
      b.cloud = null
    }),
  ],
  [
    'registry-unchecked',
    ['req-create-registry-missing', 'req-create-registry-unknown'],
    {
      checkCreate: (candidate, context) => {
        const body = candidate as Json
        const stated = String(body.registry ?? 'any')
        const credentials = { ...context.credentials, [stated]: { expiresAt: new Date('2030-01-01') } }
        return checkCreate({ registry: 'any', ...body }, { ...context, credentials })
      },
    },
  ],
  [
    'primary-without-registry',
    ['req-create-wonderframe'],
    {},
    mutated('req-create-wonderframe', (b) => {
      delete b.registry
    }),
  ],
  [
    'candidate-refused',
    ['get-200-candidate-qualifying', 'req-create-candidate-qualify'],
    {
      images: Object.fromEntries(Object.entries(images).filter(([, state]) => state !== 'candidate')),
    },
  ],
  [
    'lease-from-provider',
    ['get-200-lease-moved'],
    {
      ownershipOf: (pod, who) => {
        const owned = ownershipOf(pod, who)
        if (owned.ownership !== 'owned' || !pod.stopAt) return owned
        return { ...owned, lease: 'original', leaseEnd: pod.stopAt }
      },
    },
  ],
  ['short-cold-wait', ['@switching'], { mayCreate: (facts) => mayCreate({ ...facts, maxLeaseMinutes: -4.5 }) }],
  [
    'list-trusts-missing-cursor',
    ['list-200-inconsistent-pagination'],
    { listingState: (body) => (body.pagination.nextCursor === null ? 'complete' : listingState(body)) },
  ],
]

/** One case for each rule of the create body: undo the rule and its case is sent. */
describe('the create-body gate', () => {
  const primary = () => structuredClone(fixtures.get('req-create-wonderframe'))
  const verdict = (edit: (body: Json) => void, expiresAt?: string) => {
    const fixture = primary()
    edit(fixture.body)
    if (expiresAt) fixture.fixture.context.credentialExpiresAt = expiresAt
    return adapterVerdict(fixture, real)
  }
  const candidate = repository + digest('b2')

  it('sends the primary body', () => {
    expect(verdict(() => {})).toBe('send')
  })

  const refused: [string, (body: Json) => unknown][] = [
    ['no stopAt', (b) => delete b.stopAt],
    ['a stopAt that is no time', (b) => (b.stopAt = 'soon')],
    ['a stopAt later than WF_REQ carries', (b) => (b.stopAt = '2027-05-01T00:00:00Z')],
    ['other ports', (b) => (b.ports = ['22/tcp', '80/http'])],
    ['another cloud', (b) => (b.cloud = 'COMMUNITY')],
    ['restarts on failure', (b) => (b.restarts.policy = 'ON_FAILURE')],
    ['no terminate on exit', (b) => (b.restarts.terminateOnExit = false)],
    ['an extra field in gpu', (b) => (b.gpu.other = 1)],
    ['another GPU', (b) => (b.gpu.id = 'NVIDIA H200')],
    ['two GPUs', (b) => (b.gpu.count = 2)],
    ['a lower driver floor', (b) => (b.gpu.minCudaVersion = '12.8')],
    ['a data centre not allowed', (b) => (b.dataCenterIds = ['US-XX-1'])],
    ['two data centres', (b) => b.dataCenterIds.push('EU-SE-1')],
    ['another disk size', (b) => (b.disk = 1_000_000)],
    ['an image by tag', (b) => (b.image = `${repository}:latest`)],
    ['an extra env key', (b) => (b.env.OTHER = 'x')],
    ['an empty tag', (b) => (b.env.WF_TAG = '')],
    ['an empty key', (b) => (b.env.WF_AUTHORIZED_KEY = '')],
    ['a scope with an unknown purpose', (b) => (b.env.WF_SCOPE = 'm1/production')],
    ['a scope with two slashes', (b) => (b.env.WF_SCOPE = 'm1/x/work')],
  ]
  it.each(refused)('refuses %s', (_what, edit) => {
    expect(verdict((body) => void edit(body))).toBe('WF-E-REQUEST')
  })

  it('refuses every field the plan says is never sent', () => {
    for (const field of ['queue', 'locked', 'args', 'cmd', 'entrypoint', 'mounts', 'templateId', 'startSsh']) {
      const sent = verdict((body) => {
        body[field] = true
      })
      expect(sent, field).toBe('WF-E-REQUEST')
    }
  })

  it('never takes an unknown purpose for one that may use a candidate', () => {
    expect(imageAllows(images, candidate, undefined as unknown as Purpose)).toBe(false)
    expect(imageAllows(images, candidate, 'production' as Purpose)).toBe(false)
  })

  it('refuses a credential whose expiry is no date', () => {
    expect(verdict(() => {}, 'whenever')).toBe('WF-E-REGISTRY-EXPIRED')
  })
})

describe('ownership', () => {
  const owned = () => mapPod(fixtures.get('get-200-confirmed').body)
  const config = (pod: PodView) => ({
    image: pod.config.image,
    registry: pod.config.registry,
    args: pod.config.args,
    cmd: [] as string[],
    entrypoint: [] as string[],
    ports: pod.config.ports,
    envKeys: Object.keys(pod.env)
      .filter((key) => key !== 'WF_TAG')
      .sort(),
    scope: pod.env.WF_SCOPE ?? '',
  })

  it('leaves a pod with another key alone', () => {
    expect(ownershipOf(owned(), { ...owner, publicKey: 'ssh-ed25519 other' }).ownership).toBe('unknown')
  })

  it('does not verify a pod with an extra env key, even a signed one', () => {
    const pod = owned()
    pod.env = { ...pod.env, EXTRA: 'x' }
    pod.env.WF_TAG = podTag(owner.secret, pod.env.WF_REQ as string, config(pod))
    expect(ownershipOf(pod, owner).ownership).toBe('unverifiable')
  })

  it('does not verify a pod that runs another command, even a signed one', () => {
    const pod = owned()
    pod.config.args = 'sleep 1'
    pod.env.WF_TAG = podTag(owner.secret, pod.env.WF_REQ as string, { ...config(pod), args: 'sleep 1' })
    expect(ownershipOf(pod, owner).ownership).toBe('unverifiable')
  })
})

describe('placement across observations', () => {
  it.each([
    ['usdPerHour', (pod: PodView) => (pod.usdPerHour = { kind: 'value', value: 1.2 })],
    ['gpuCount', (pod: PodView) => (pod.placement.gpuCount = { kind: 'value', value: 2 })],
  ])('finds two values of %s contradictory', (field, edit) => {
    const prior = mapPod(fixtures.get('get-200-confirmed').body)
    const pod = structuredClone(prior)
    edit(pod)
    const found = classify(pod, CONFIG, { observedAt: new Date('2026-12-21T10:05:00Z'), prior })
    expect(found.verdicts[field]).toBe('contradictory')
  })
})

describe('the Runpod contract, offline', () => {
  it('reads the pinned schema', () => {
    expect(createHash('sha256').update(schemaText).digest('hex')).toBe(SCHEMA_SHA256)
  })

  it('has every fixture', () => {
    expect(fixtures.size).toBe(77)
    const primary = fixtures.get('req-create-wonderframe').body
    expect(primary.registry).toBe('regfx0001')
  })

  it.each([...fixtures.keys()])('%s maps as expected', (id) => {
    expect(problems(fixtures.get(id), real)).toEqual([])
  })

  it('keeps the exact boundaries and the machine-switching table', () => {
    expect(boundaries(real)).toEqual([])
    expect(switching(real)).toEqual([])
  })

  it('has all fifteen plants', () => {
    expect(PLANTS).toHaveLength(15)
  })

  it.each(PLANTS)('catches %s', (_name, where, defect, changed) => {
    const failed = failures({ ...real, ...defect }, changed)
    for (const place of where) expect(failed).toContain(place)
  })

  it('refuses a purpose the image state does not allow', () => {
    const candidate = repository + digest('b2')
    expect((['work', 'qualify', 'experiment'] as Purpose[]).map((p) => imageAllows(images, candidate, p))).toEqual([
      false,
      true,
      true,
    ])
    expect(imageAllows(images, `${repository}${digest('ee')}`, 'qualify')).toBe(false)
  })
})
