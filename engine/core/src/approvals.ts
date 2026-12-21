import { z } from 'zod'
import { WfError } from './errors'

/** What a person approved, in their own typed words, with the hash of what they were shown. */
export const APPROVAL_KINDS = ['plan', 'budget', 'upload', 'download', 'destructive', 'experiment'] as const
/** In the schema from M0, recorded from M2. */
export const CREATIVE_KINDS = ['look', 'draft', 'final', 'narration', 'likeness', 'fixture-look'] as const

const BudgetSchema = z.strictObject({
  scope: z.string().min(1),
  capCents: z.int().positive(),
  ceilingCents: z.int().nonnegative(),
  maxLeaseMinutes: z.int().positive(),
  createsPerDay: z.int().positive().optional(),
  idleWindowMinutes: z.int().positive().optional(),
})
export type Budget = z.infer<typeof BudgetSchema>

export const ApprovalSchema = z
  .strictObject({
    kind: z.enum([...APPROVAL_KINDS, ...CREATIVE_KINDS]),
    /** A project id, or `engine` for the engine-wide file. */
    subject: z.string().min(1),
    words: z.string().min(1),
    date: z.iso.datetime(),
    shownSha256: z.string().regex(/^[0-9a-f]{64}$/),
    budget: BudgetSchema.optional(),
  })
  .refine((entry) => (entry.kind === 'budget') === (entry.budget !== undefined), 'a budget entry, and only it, has a budget')
export type Approval = z.infer<typeof ApprovalSchema>

export const ApprovalsSchema = z.strictObject({ version: z.literal(1), approvals: z.array(ApprovalSchema) })
export type Approvals = z.infer<typeof ApprovalsSchema>

export function isRecordedNow(kind: string): kind is (typeof APPROVAL_KINDS)[number] {
  return (APPROVAL_KINDS as readonly string[]).includes(kind)
}

/** An accident guard for the cold reconcile: one machine, one listing, once, for 30 minutes. */
export const AckSchema = z.strictObject({
  machineId: z.string().min(1),
  listingSha256: z.string().regex(/^[0-9a-f]{64}$/),
  issuedAt: z.iso.datetime(),
  used: z.boolean(),
})
export type Ack = z.infer<typeof AckSchema>

const ACK_VALID_MS = 30 * 60 * 1000

export function checkAck(ack: Ack, now: { machineId: string; listingSha256: string; time: Date }): void {
  const age = now.time.getTime() - Date.parse(ack.issuedAt)
  const wrong = ack.used
    ? 'it was already used'
    : ack.machineId !== now.machineId
      ? 'it was given on another machine'
      : ack.listingSha256 !== now.listingSha256
        ? 'the listing has changed since'
        : age < 0 || age > ACK_VALID_MS
          ? 'it is more than 30 minutes old'
          : undefined
  if (wrong) throw new WfError('WF-E-ACK', `the acknowledgement does not count: ${wrong}`)
}
