import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type Ack,
  type Approval,
  APPROVAL_KINDS,
  type Approvals,
  ApprovalsSchema,
  type Budget,
  canonicalJson,
  checked,
  compile,
  CREATIVE_KINDS,
  isRecordedNow,
  NameSchema,
  parseData,
  planHash,
  priceCents,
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

/** An accident guard against an agent, not a barrier: it needs a terminal and typed words. */
export default async function approve(invocation: Invocation): Promise<void> {
  const { args, options, context } = invocation
  const { root, env, io } = context
  const [subject, kind] = args
  if (!subject || !kind) throw new WfError('WF-E-USAGE', 'approve needs a subject (a project, or engine) and a kind')
  if ((CREATIVE_KINDS as readonly string[]).includes(kind)) {
    throw new WfError('WF-E-APPROVAL-KIND', `${kind} approvals are recorded from M2`)
  }
  if (!isRecordedNow(kind) && kind !== COLD) {
    throw new WfError('WF-E-APPROVAL-KIND', `"${kind}" is not one of ${[...APPROVAL_KINDS, COLD].join(', ')}`)
  }
  const needs = NEEDS[kind] as readonly string[]
  const allowed = kind === 'budget' ? [...needs, 'creates-per-day', 'idle-window'] : needs
  const missing = needs.filter((name) => typeof options[name] !== 'string')
  const unknown = Object.keys(options).filter((name) => !allowed.includes(name))
  if (missing.length + unknown.length > 0) {
    throw new WfError('WF-E-USAGE', `${kind} takes ${allowed.map((n) => `--${n}`).join(' ') || 'no options'}`, {
      missing: missing.map((n) => `--${n}`),
    })
  }
  if (!io.isTTY) throw new WfError('WF-E-NO-TTY', 'an approval needs a person at a terminal')
  const engineWide = subject === 'engine'
  if (!engineWide) checked('the project name', subject, NameSchema)
  if (engineWide ? kind === 'plan' : kind === COLD) {
    throw new WfError('WF-E-USAGE', `${kind} is not approved for ${subject}`)
  }

  const dir = engineWide ? root : join(root, 'projects', subject)
  if (!existsSync(dir)) throw new WfError('WF-E-UNKNOWN-ID', `there is no project "${subject}"`)

  const shown: string[] = [`${kind} for ${subject}`]
  let budget: Budget | undefined
  let listingSha256: string | undefined
  if (kind === 'budget' || kind === COLD) {
    const provider = await invocation.provider?.()
    if (!provider) throw new WfError('WF-E-NO-CREDENTIAL', `${kind} reads the provider, and no key is stored`)
    if (kind === 'budget') {
      const balance = await provider.balance()
      if (!balance.prepaid) throw new WfError('WF-E-BOUND', 'the account is not prepaid, so nothing stops its spending')
      const whole = (name: string) => {
        const told = options[name]
        if (told === undefined) return undefined
        if (!/^[1-9]\d{0,5}$/.test(String(told))) throw new WfError('WF-E-VALUE', `--${name} is a whole number`)
        return Number(told)
      }
      budget = {
        scope: String(options.scope),
        capCents: typedCents(String(options.cap)),
        // The balance seen now is the most there may be at any later create. Rounded up, as every price is.
        ceilingCents: priceCents(balance.usd),
        maxLeaseMinutes: whole('max-lease') as number,
        createsPerDay: whole('creates-per-day'),
        idleWindowMinutes: whole('idle-window'),
      }
      shown.push('Confirm that automatic top-up is off in the provider console.')
    } else {
      const listing = await provider.list()
      if ('incomplete' in listing) throw new WfError('WF-E-ACK', 'the listing is incomplete, so there is nothing to acknowledge')
      listingSha256 = sha256(canonicalJson(listing.map(({ id, state }) => ({ id, state })).sort((a, b) => a.id.localeCompare(b.id))))
      shown.push(`pods listed: ${listing.length === 0 ? 'none' : listing.map((p) => `${p.id} (${p.state})`).join(', ')}`)
    }
  }
  if (kind === 'plan') {
    const workspace = await loadProject(root, env, subject)
    const plan = compile(workspace.loaded)
    const tree = plan.shots[0]?.tree
    if (!tree) throw new WfError('WF-E-DATA', `${subject} has no shots to approve`)
    const hash = planHash({ tree, decls: declsOf(workspace), inputs: workspace.inputs }, unitsOf(workspace, plan))
    shown.push(`${plan.shots.length} shots, ${plan.frames} frames, plan ${hash}`)
  }
  for (const name of needs) if (kind !== 'budget') shown.push(`${name}: ${options[name]}`)
  if (budget) shown.push(canonicalJson(budget))

  const text = shown.join('\n')
  io.out(text)
  const phrase = `approve ${kind} ${subject}`
  const words = (await io.ask(`Type "${phrase}" to record it: `)).trim()
  if (words !== phrase) throw new WfError('WF-E-NOT-CONFIRMED', 'the words did not match, so nothing was recorded')
  const at = context.now().toISOString()

  if (listingSha256) {
    const dirs = userDirs(env)
    const machineFile = join(dirs.config, 'machine-id')
    if (!existsSync(machineFile)) throw new WfError('WF-E-NOT-SET-UP', 'this machine has no id')
    const ack: Ack = { machineId: readFileSync(machineFile, 'utf8').trim(), listingSha256, issuedAt: at, used: false }
    makeDir(dirs.state, 0o700)
    writeWhole(join(dirs.state, 'cold-reconcile-ack.json'), `${JSON.stringify(ack)}\n`, 0o600)
    io.out('acknowledged on this machine, for one use within 30 minutes')
    return
  }

  const file = join(dir, 'approvals.json')
  const before: Approvals = existsSync(file)
    ? checked(file, parseData(file, readFileSync(file, 'utf8')), ApprovalsSchema)
    : { version: 1, approvals: [] }
  const entry: Approval = { kind: kind as Approval['kind'], subject, words, date: at, shownSha256: sha256(text), budget }
  const after = checked(file, { version: 1, approvals: [...before.approvals, entry] }, ApprovalsSchema)
  writeWhole(file, `${JSON.stringify(after, null, 2)}\n`)
  io.out(`recorded in ${engineWide ? 'approvals.json' : `projects/${subject}/approvals.json`}`)
}
