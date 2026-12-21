import { WfError } from './errors'

/** Money in whole cents, time in whole seconds, and every rounding up (61-RUN-6). No sum uses binary fractions. */
/** Every input is checked, not only the product: a fraction of a cent may multiply into a whole number. */
const whole = (...values: number[]): void => {
  const bad = values.find((value) => !Number.isSafeInteger(value) || value < 0)
  if (bad !== undefined) throw new WfError('WF-E-VALUE', `${bad} is not a whole amount`)
}

const ceilDiv = (numerator: number, divisor: number): number => {
  whole(numerator)
  return Math.floor((numerator + divisor - 1) / divisor)
}

/** A price as a provider states it, in cents, rounded up. */
export function priceCents(usd: number): number {
  if (!Number.isFinite(usd) || usd < 0) throw new WfError('WF-E-VALUE', `${usd} is not a price`)
  // Nine places keep what a provider could state and drop what binary fractions add.
  return Math.ceil(Math.round(usd * 1_000_000_000) / 10_000_000)
}

/** An amount a person types, such as a cap. More than cents is refused, never rounded. */
export function typedCents(text: string): number {
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) throw new WfError('WF-E-VALUE', `"${text}" is not an amount in dollars and cents`)
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

const BRING_UP_SPARE = 600

export interface LeaseParts {
  readonly coldStartSeconds: number
  readonly uploadSeconds: number
  readonly jobSeconds: number
  readonly holdSeconds: number
}

/** cold start + upload + job × 1.5 + hold + 10 min, in whole minutes, rounded up. */
export function leaseMinutes({ coldStartSeconds, uploadSeconds, jobSeconds, holdSeconds }: LeaseParts): number {
  whole(coldStartSeconds, uploadSeconds, jobSeconds, holdSeconds)
  return ceilDiv(2 * (coldStartSeconds + uploadSeconds + holdSeconds + BRING_UP_SPARE) + 3 * jobSeconds, 120)
}

export function maxLeaseMinutes(upperEstimateMinutes: number): number {
  return ceilDiv(upperEstimateMinutes, 5) * 5
}

export function projectionCents(centsPerHour: number, minutes: number): number {
  whole(centsPerHour, minutes)
  return ceilDiv(centsPerHour * minutes * 60, 3600)
}

/** One runaway lease: the lease, 1.5 min to stop, 5 min of billing tail and 1 min of clock skew. */
export function exposureCents(centsPerHour: number, maxLease: number): number {
  whole(centsPerHour, maxLease)
  return ceilDiv(centsPerHour * (maxLease * 60 + 90 + 300 + 60), 3600)
}

/** A pod counts as the larger of what was billed and its price for its time plus 5 minutes (C25). */
export function podSpendCents(billedCents: number, centsPerHour: number, elapsedSeconds: number): number {
  whole(billedCents, centsPerHour, elapsedSeconds)
  return Math.max(billedCents, ceilDiv(centsPerHour * (elapsedSeconds + 300), 3600))
}

export function withinLease(lease: number, maxLease: number): boolean {
  return lease <= maxLease
}

export function withinCap(spentCents: number, projection: number, exposure: number, capCents: number): boolean {
  return spentCents + projection + exposure <= capCents
}
