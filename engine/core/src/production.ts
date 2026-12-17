import { z } from 'zod'

const NameSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower-case-with-dashes')
/** `gate.bolt`: a cast member and one of its anchors or drivers. */
const TargetSchema = z.string().regex(/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/, 'use cast-member.name')

const PartSchema = z.strictObject({
  id: z.string(),
  options: z.record(z.string(), z.string()).optional(),
})

const ActionSchema = z.discriminatedUnion('verb', [
  z.strictObject({ verb: z.literal('attend'), target: TargetSchema }),
  z.strictObject({
    verb: z.literal('run'),
    target: TargetSchema,
    to: NameSchema,
    seconds: z.number().positive().optional(),
  }),
  z.strictObject({
    verb: z.literal('reveal'),
    target: TargetSchema,
    as: NameSchema,
    seconds: z.number().positive().optional(),
  }),
  z.strictObject({
    verb: z.literal('annotate'),
    target: TargetSchema,
    words: NameSchema,
    side: z.enum(['left', 'right', 'above', 'below']),
    seconds: z.number().positive().optional(),
  }),
  z.strictObject({
    verb: z.literal('camera'),
    on: TargetSchema,
    framing: NameSchema,
    seconds: z.number().positive().optional(),
  }),
])

const BeatSchema = z.strictObject({
  /** A cue marked in the shot's narration, or `start`. */
  cue: NameSchema,
  plusSeconds: z.number().optional(),
  actions: z.array(ActionSchema).min(1).readonly(),
})

const ShotSchema = z.strictObject({
  id: NameSchema,
  set: PartSchema,
  cast: z.record(NameSchema, PartSchema),
  /** Key into the words file. Sentences never appear in a shot. Leave it out for a shot without a voice. */
  say: NameSchema.optional(),
  /** The least time the shot lasts. */
  seconds: z.number().positive().optional(),
  camera: z.strictObject({ on: TargetSchema, framing: NameSchema }),
  /** Driver positions before the first beat, where they differ from the resource's own. */
  begin: z.record(TargetSchema, NameSchema).optional(),
  beats: z.array(BeatSchema),
  /** Checks this shot may break, and why. */
  allow: z.array(z.strictObject({ check: NameSchema, because: z.string().min(10) })).optional(),
})

export const ProductionSchema = z.strictObject({
  id: NameSchema,
  maximumSeconds: z.number().positive().optional(),
  shots: z.array(ShotSchema).min(1),
})

export type Production = z.infer<typeof ProductionSchema>
export type Shot = z.infer<typeof ShotSchema>
export type Beat = z.infer<typeof BeatSchema>
export type Action = z.infer<typeof ActionSchema>

/** One language's words: narration with cue markers, and in-scene labels. */
export const WordsSchema = z.record(NameSchema, z.string().min(1))
export type Words = z.infer<typeof WordsSchema>
