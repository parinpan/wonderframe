import { z } from 'zod'

/** What every shared default must say: why it is a good one, and on which day the owner approved it, if they have. */
export const Approval = {
  because: z.string().min(10, 'say why, for whoever is given it'),
  approved: z.iso.date().nullable(),
}

/** A value that a film was given because it said nothing. Finals refuse one that nobody approved. */
export interface Assumption {
  readonly what: string
  /** What was given, and why that is a good choice. */
  readonly value: string | number
  readonly because: string
  readonly approved: string | null
}

export type Assume = (assumption: Assumption) => void
