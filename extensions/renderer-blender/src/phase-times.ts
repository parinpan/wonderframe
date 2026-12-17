import { z } from 'zod'

/** Seconds spent in each part of a frame, and the most memory Blender held. */
export const PhaseTimesSchema = z.strictObject({
  build: z.number(),
  warmUp: z.number(),
  frame: z.number(),
  trace: z.number(),
  denoise: z.number(),
  syncAndSave: z.number(),
  peakMemoryGb: z.number(),
})

export const EnduranceSchema = z.strictObject({
  frames: z.number(),
  frame: z.number(),
  slowdown: z.number(),
  memoryGb: z.array(z.tuple([z.number(), z.number()])),
})

export type PhaseTimes = z.infer<typeof PhaseTimesSchema>
