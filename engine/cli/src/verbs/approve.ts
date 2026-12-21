import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type Ack,
  APPROVAL_KINDS,
  type Approval,
  type Approvals,
  ApprovalsSchema,
  type Budget,
  CREATIVE_KINDS,
  canonicalJson,
  checked,
  compile,
  isRecordedNow,
  NameSchema,
  type ProviderRead,
  parseData,
  planHash,
  priceCents,
  SCOPE_NAME,
  sha256,
  typedCents,
  WfError,
} from '@wf/core'
import type { Invocation } from '../context'
import { userDirs } from '../paths'
import { declsOf, unitsOf } from '../plan'
import { loadProject } from '../workspace'
import { makeDir, writeWhole } from '../write'

const COLD = 'cold-reconcile'

/** What each kind must be told. The answer is shown to the person before they type. */
const NEEDS: Record<string, readonly string[]> = {
  plan: [],
  budget: ['scope', 'cap', 'max-lease'],
  upload: ['data', 'destination'],
  download: ['name', 'source', 'size'],
  destructive: ['what'],
  experiment: ['id', 'residual'],
  [COLD]: [],
}

type Options = Invocation['options']

interface Request {
  readonly subject: string
  readonly kind: string
  readonly options: Options
}

interface Shown {
  readonly lines: string[]
  readonly budget?: Budget
  readonly listingSha256?: string
}

function parseRequest({ args, options }: Invocation): Request {
  const [subject, kind] = args
  if (!subject || !kind) throw new WfError('WF-E-USAGE', 'approve needs a subject (a project, or engine) and a kind')
  if ((CREATIVE_KINDS as readonly string[]).includes(kind)) {
    throw new WfError('WF-E-APPROVAL-KIND', `${kind} approvals are recorded from M2`)
  }
  if (!isRecordedNow(kind) && kind !== COLD) {
    throw new WfError('WF-E-APPROVAL-KIND', `"${kind}" is not one of ${[...APPROVAL_KINDS, COLD].join(', ')}`)
  }
  checkOptions(kind, options)
  return { subject, kind, options }
}

function checkOptions(kind: string, options: Options): void {
  const needs = NEEDS[kind] as readonly string[]
  const allowed = kind === 'budget' ? [...needs, 'creates-per-day', 'idle-window'] : needs
  const missing = needs.filter((name) => typeof options[name] !== 'string')
  const unknown = Object.keys(options).filter((name) => !allowed.includes(name))
  if (missing.length + unknown.length > 0) {
    throw new WfError('WF-E-USAGE', `${kind} takes ${allowed.map((n) => `--${n}`).join(' ') || 'no options'}`, {
      missing: missing.map((n) => `--${n}`),
    })
  }
}

/** Where the record goes. It refuses a subject the kind is not approved for, before anything is shown. */
function recordDir({ subject, kind }: Request, root: string): string {
  const engineWide = subject === 'engine'
  if (!engineWide) checked('the project name', subject, NameSchema)
  if (engineWide ? kind === 'plan' : kind === COLD) {
    throw new WfError('WF-E-USAGE', `${kind} is not approved for ${subject}`)
  }
  const dir = engineWide ? root : join(root, 'projects', subject)
  if (!existsSync(dir)) throw new WfError('WF-E-UNKNOWN-ID', `there is no project "${subject}"`)
  return dir
}

function whole(options: Options, name: string): number | undefined {
  const told = options[name]
  if (told === undefined) return undefined
  if (!/^[1-9]\d{0,5}$/.test(String(told))) throw new WfError('WF-E-VALUE', `--${name} is a whole number`)
  return Number(told)
}

async function reach(invocation: Invocation, kind: string): Promise<ProviderRead> {
  const provider = await invocation.provider?.()
  if (!provider) throw new WfError('WF-E-NO-CREDENTIAL', `${kind} reads the provider, and no key is stored`)
  return provider
}

async function showBudget(invocation: Invocation, { kind, options }: Request): Promise<Shown> {
  const capCents = typedCents(String(options.cap))
  if (capCents <= 0) throw new WfError('WF-E-VALUE', '--cap is more than nothing')
  const scope = String(options.scope)
  if (!SCOPE_NAME.test(scope)) throw new WfError('WF-E-VALUE', '--scope is a plain name')
  const balance = await (await reach(invocation, kind)).balance()
  if (!balance.prepaid) throw new WfError('WF-E-BOUND', 'the account is not prepaid, so nothing stops its spending')
  const budget: Budget = {
    scope,
    capCents,
    // The balance seen now is the most there may be at any later create. Rounded up, as every price is.
    ceilingCents: priceCents(balance.usd),
    maxLeaseMinutes: whole(options, 'max-lease') as number,
    createsPerDay: whole(options, 'creates-per-day'),
    idleWindowMinutes: whole(options, 'idle-window'),
  }
  return { lines: ['Confirm that automatic top-up is off in the provider console.', canonicalJson(budget)], budget }
}

async function showListing(invocation: Invocation, { kind }: Request): Promise<Shown> {
  const listing = await (await reach(invocation, kind)).list()
  if ('incomplete' in listing) {
    throw new WfError('WF-E-ACK', 'the listing is incomplete, so there is nothing to acknowledge')
  }
  const seen = listing.map(({ id, state }) => ({ id, state })).sort((a, b) => a.id.localeCompare(b.id))
  const pods = seen.map((pod) => `${pod.id} (${pod.state})`).join(', ') || 'none'
  return { lines: [`pods listed: ${pods}`], listingSha256: sha256(canonicalJson(seen)) }
}

async function showPlan({ context }: Invocation, { subject }: Request): Promise<Shown> {
  const workspace = await loadProject(context.root, context.env, subject)
  const plan = compile(workspace.loaded)
  if (plan.shots.length === 0) throw new WfError('WF-E-DATA', `${subject} has no shots to approve`)
  const inputs = { shots: plan.shots, decls: declsOf(workspace), inputs: workspace.inputs }
  const hash = planHash(inputs, unitsOf(workspace, plan))
  return { lines: [`${plan.shots.length} shots, ${plan.frames} frames, plan ${hash}`] }
}

/** What the person is shown before they type. */
async function show(invocation: Invocation, request: Request): Promise<Shown> {
  if (request.kind === 'budget') return showBudget(invocation, request)
  if (request.kind === COLD) return showListing(invocation, request)
  if (request.kind === 'plan') return showPlan(invocation, request)
  const needs = NEEDS[request.kind] as readonly string[]
  return { lines: needs.map((name) => `${name}: ${request.options[name]}`) }
}

function acknowledge({ env, io }: Invocation['context'], listingSha256: string, at: string): void {
  const dirs = userDirs(env)
  const machineFile = join(dirs.config, 'machine-id')
  if (!existsSync(machineFile)) throw new WfError('WF-E-NOT-SET-UP', 'this machine has no id')
  const ack: Ack = { machineId: readFileSync(machineFile, 'utf8').trim(), listingSha256, issuedAt: at, used: false }
  makeDir(dirs.state, 0o700)
  writeWhole(join(dirs.state, 'cold-reconcile-ack.json'), `${JSON.stringify(ack)}\n`, 0o600)
  io.out('acknowledged on this machine, for one use within 30 minutes')
}

function record(dir: string, entry: Approval): void {
  const file = join(dir, 'approvals.json')
  const before: Approvals = existsSync(file)
    ? checked(file, parseData(file, readFileSync(file, 'utf8')), ApprovalsSchema)
    : { version: 1, approvals: [] }
  const after = checked(file, { version: 1, approvals: [...before.approvals, entry] }, ApprovalsSchema)
  writeWhole(file, `${JSON.stringify(after, null, 2)}\n`)
}

/** An accident guard against an agent, not a barrier: it needs a terminal and typed words. */
export default async function approve(invocation: Invocation): Promise<void> {
  const { context } = invocation
  const { io, root } = context
  const request = parseRequest(invocation)
  const { subject, kind } = request
  if (!io.isTTY) throw new WfError('WF-E-NO-TTY', 'an approval needs a person at a terminal')
  const dir = recordDir(request, root)

  const { lines, budget, listingSha256 } = await show(invocation, request)
  const text = [`${kind} for ${subject}`, ...lines].join('\n')
  io.out(text)
  const phrase = `approve ${kind} ${subject}`
  const words = (await io.ask(`Type "${phrase}" to record it: `)).trim()
  if (words !== phrase) throw new WfError('WF-E-NOT-CONFIRMED', 'the words did not match, so nothing was recorded')
  const at = context.now().toISOString()
  if (listingSha256) return acknowledge(context, listingSha256, at)
  record(dir, { kind: kind as Approval['kind'], subject, words, date: at, shownSha256: sha256(text), budget })
  io.out(`recorded in ${subject === 'engine' ? 'approvals.json' : `projects/${subject}/approvals.json`}`)
}
