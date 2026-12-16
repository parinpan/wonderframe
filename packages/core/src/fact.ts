import { z } from 'zod'

const FactSchema = z.strictObject({
  id: z.string().min(1),
  claim: z.string().min(1),
  /** Scenes that say or show this claim. */
  scenes: z.array(z.string()).min(1),
  sources: z.array(z.strictObject({ title: z.string(), url: z.url(), accessed: z.iso.date() })).min(1),
  note: z.string().optional(),
})

export const FactSheetSchema = z.strictObject({
  facts: z.array(FactSchema).min(1),
  /** What the pictures leave out or bend, so a reviewer can judge it. */
  simplifications: z.array(z.string()),
})

export type Fact = z.infer<typeof FactSchema>
export type FactSheet = z.infer<typeof FactSheetSchema>
