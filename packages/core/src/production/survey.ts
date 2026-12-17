import { z } from 'zod'

const EdgesSchema = z.tuple([z.number(), z.number(), z.number(), z.number()])

/** What the camera sees of one shot, measured without rendering it. */
export const SurveySchema = z.strictObject({
  shot: z.string(),
  /** Per anchor, its pixels on every frame: left, top, right, bottom. Null when behind the camera. */
  anchors: z.record(z.string(), z.array(EdgesSchema.nullable())),
  /** Per anchor, the share of it that something else covers, on sampled frames. */
  hidden: z.record(z.string(), z.array(z.tuple([z.number(), z.number()]))),
  calibration: z
    .array(z.strictObject({ frame: z.number(), anchor: z.string(), rays: z.number(), pixels: z.number() }))
    .optional(),
  seconds: z.number(),
})

export type Survey = z.infer<typeof SurveySchema>
