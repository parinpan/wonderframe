import { z } from 'zod'
import { ActionSchema, AnchorSchema, ControlSchema, FramingSchema, PositionSchema, WordsKeySchema } from './action'
import { NameSchema } from './names'

const ResourceIdSchema = z.string().meta({ id: 'ResourceId' })

/** Why something is as it is. Nothing reads it but people. */
const note = z.string().optional()

const PartSchema = z.strictObject({
  id: ResourceIdSchema,
  options: z.record(z.string(), z.string()).optional(),
})

const BeatSchema = z.strictObject({
  /** A cue marked in the shot's narration, or `start`. */
  cue: NameSchema,
  plusSeconds: z.number().optional(),
  actions: z.array(ActionSchema).min(1).readonly(),
  note,
})

const ShotSchema = z.strictObject({
  id: NameSchema,
  set: PartSchema,
  cast: z.record(NameSchema, PartSchema),
  /** Key into the words file. Sentences never appear in a shot. Leave it out for a shot without a voice. */
  say: WordsKeySchema.optional(),
  /** The least time the shot lasts. */
  seconds: z.number().positive().optional(),
  camera: z.strictObject({ on: AnchorSchema, framing: FramingSchema }),
  /** Driver positions before the first beat, where they differ from the resource's own. */
  begin: z.record(ControlSchema, PositionSchema).optional(),
  beats: z.array(BeatSchema),
  /** Checks this shot may break, and why. */
  allow: z.array(z.strictObject({ check: NameSchema, because: z.string().min(10) })).optional(),
  note,
})

export const ProductionSchema = z.strictObject({
  /** For editors only. */
  $schema: z.string().optional(),
  id: NameSchema,
  maximumSeconds: z.number().positive().optional(),
  shots: z.array(ShotSchema).min(1),
  note,
})

export type Production = z.infer<typeof ProductionSchema>
export type Shot = z.infer<typeof ShotSchema>
export type Beat = z.infer<typeof BeatSchema>

/** One language's words: narration with cue markers, and in-scene labels. */
export const WordsSchema = z.record(NameSchema, z.string().min(1))
export type Words = z.infer<typeof WordsSchema>
