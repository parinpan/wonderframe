/** Every error a person or an agent can see: what failed, what is safe, what is missing, what it cost, what next (C8). */
export const ERRORS = {
  'WF-E-USAGE': { next: 'Run the command again with the arguments it names.' },
  'WF-E-DATA': { next: 'Fix the named file.' },
  'WF-E-UNKNOWN-ID': { next: 'Use an id that exists, or add the resource.' },
  'WF-E-UNBOUND': { next: 'Bind the role in the profile or the project.' },
  'WF-E-UNDECLARED': { next: 'Remove the value, or declare it in the owning manifest.' },
  'WF-E-UNSTATED': { next: 'State the choice in the profile, project or shot.' },
  'WF-E-AMBIGUOUS': { next: 'Keep one of the two values.' },
  'WF-E-VALUE': { next: 'Give a value of the declared type and range.' },
  'WF-E-UNSUPPORTED': { next: 'Remove it until the milestone that builds it.' },
  'WF-E-EXISTS': { next: 'Choose another name. Nothing was overwritten.' },
  'WF-E-INSECURE-FILE': { next: 'Run chmod 600 on the named file, then retry.' },
  'WF-E-PATH-REFUSED': { next: 'Use a path the message allows.' },
  'WF-E-NOT-SET-UP': { next: 'The owner runs `npm run wf -- setup` in their own terminal.' },
  'WF-E-NO-CREDENTIAL': { next: 'The owner runs `npm run wf -- credentials add <service>`, built in M1.' },
  'WF-E-NO-TTY': { next: 'The owner runs this command in their own terminal.' },
  'WF-E-NOT-CONFIRMED': { next: 'Run the command again and type the words it shows.' },
  'WF-E-APPROVAL-KIND': { next: 'Use an approval kind this milestone records.' },
  'WF-E-ACK': { next: 'Run the cold reconcile again and acknowledge the new listing.' },
  'WF-E-MEDIA-WRITE': { next: 'Media is made on the pod; only narration is written here, from M3.' },
  'WF-E-SPAWN': { next: 'Only the listed local tools may run.' },
  'WF-E-FIXTURES': { next: 'Set WF_FIXTURES=1 for test fixtures, or name a real resource.' },
  'WF-E-BOUND': { next: 'Lower the job, or ask the owner for a larger budget.' },
  'WF-E-NOT-BUILT': { next: 'Wait for the milestone that builds it.' },
  'WF-E-COLD-RECONCILE': { next: 'Import the ledger, wait out the longest lease, or state first use.' },
  'WF-E-UNRESOLVED': { next: 'Settle the unresolved request first.' },
  'WF-E-OWNED-POD': { next: 'End or reuse the live pod first.' },
  'WF-E-NO-BUDGET': { next: 'The owner approves a budget for this scope.' },
  'WF-E-REGISTRY-MISSING': { next: 'Store the image pull credential id in the settings.' },
  'WF-E-REGISTRY-UNKNOWN': { next: 'Check the credential id in the provider console.' },
  'WF-E-REGISTRY-EXPIRED': { next: 'The owner replaces the credential before the next run.' },
  'WF-E-REGISTRY-UNEXPECTED': { next: 'Send no credential for a public image.' },
  'WF-E-IMAGE-NOT-QUALIFIED': { next: 'Qualify the image first.' },
  'WF-E-IMAGE-REJECTED': { next: 'Use another image.' },
  'WF-E-REQUEST': { next: 'This is a defect in the request builder; nothing was sent.' },
  'WF-E-PROVIDER-CONTRACT': { next: 'The provider answered outside its pinned contract; nothing was assumed.' },
  'WF-E-INTERNAL': { next: 'This is a defect. Report it with the command you ran.' },
} as const

export type ErrorCode = keyof typeof ERRORS

export interface ErrorFields {
  readonly code: ErrorCode
  readonly failed: string
  readonly storedAndVerified: readonly string[]
  readonly missing: readonly string[]
  readonly spentUsd: number | 'none'
  readonly next: string
}

type Extra = Partial<Pick<ErrorFields, 'storedAndVerified' | 'missing' | 'spentUsd' | 'next'>>

export class WfError extends Error implements ErrorFields {
  readonly code: ErrorCode
  readonly failed: string
  readonly storedAndVerified: readonly string[]
  readonly missing: readonly string[]
  readonly spentUsd: number | 'none'
  readonly next: string

  constructor(code: ErrorCode, failed: string, extra: Extra = {}) {
    super(`${code}: ${failed}`)
    this.code = code
    this.failed = failed
    this.storedAndVerified = extra.storedAndVerified ?? []
    this.missing = extra.missing ?? []
    this.spentUsd = extra.spentUsd ?? 'none'
    this.next = extra.next ?? ERRORS[code].next
  }

  fields(): ErrorFields {
    const { code, failed, storedAndVerified, missing, spentUsd, next } = this
    return { code, failed, storedAndVerified, missing, spentUsd, next }
  }
}
