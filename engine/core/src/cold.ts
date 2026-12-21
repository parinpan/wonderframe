import type { ErrorCode } from './errors'

/**
 * May a machine create a pod (plan §10.3)? A machine whose ledger is missing cannot know of a request still in flight,
 * so two empty listings prove nothing: it needs the ledger, or the longest lease to have passed, or the owner's word
 * that nothing was ever created. The reconcile that gathers these facts arrives in M1.
 */
export interface ColdFacts {
  readonly budgetApproved: boolean
  /** An owned pod is visible and alive. */
  readonly ownedPodLive: boolean
  /** The states of the attempts in the ledger, or null when this machine has no ledger for the account. */
  readonly ledger: readonly string[] | null
  readonly minutesSinceFirstListing: number
  readonly maxLeaseMinutes: number
  readonly firstUseStated: boolean
}

export const LISTING_DELAY_MINUTES = 2
/** 1.5 min to stop and 5 min of billing tail. */
const AFTER_LEASE_MINUTES = 6.5

export function mayCreate(facts: ColdFacts): ErrorCode | 'create' {
  if (!facts.budgetApproved) return 'WF-E-NO-BUDGET'
  if (facts.ownedPodLive) return 'WF-E-OWNED-POD'
  if (facts.ledger) {
    return facts.ledger.some((state) => ['PREPARED', 'SENT', 'UNRESOLVED'].includes(state))
      ? 'WF-E-UNRESOLVED'
      : 'create'
  }
  const needed = facts.firstUseStated ? LISTING_DELAY_MINUTES : facts.maxLeaseMinutes + AFTER_LEASE_MINUTES
  return facts.minutesSinceFirstListing >= needed ? 'create' : 'WF-E-COLD-RECONCILE'
}
