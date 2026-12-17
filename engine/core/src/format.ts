import { z } from 'zod'

/** The picture a film is delivered in. It says nothing about how the film looks. */
export const FormatSchema = z.strictObject({
  id: z.string(),
  width: z.int().positive(),
  height: z.int().positive(),
  fps: z.int().positive(),
  /** Where words and essentials may go: what no platform's own buttons cover. */
  safeArea: z.strictObject({ left: z.int(), top: z.int(), width: z.int(), height: z.int() }),
})

export type Format = z.infer<typeof FormatSchema>
