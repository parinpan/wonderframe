import { z } from 'zod'
import { ActionSchema, ControlSchema, OwnedNameSchema, PositionSchema, WordsKeySchema } from './action'
import { NameSchema } from './names'

/** Why something is as it is. Nothing reads it but people. */
const note = z.string().optional()

const ShareSchema = z.number().min(0).max(1)

/** In the film's own folder, such as `pictures/pump.svg`. */
export const OwnPictureSchema = z
  .string()
  .regex(/^(?!.*\.\.)[\w-][\w ./-]*\.(png|jpe?g|svg)$/, 'use a .png, .jpg or .svg in the film\u2019s own folder')

const MaskSchema = z.union([
  z.strictObject({ shape: z.literal('ellipse') }),
  /** `corner` is a share of the shorter side. */
  z.strictObject({ shape: z.literal('rounded'), corner: z.number().min(0).max(0.5) }),
  /** Shows where the picture is solid. */
  z.strictObject({ picture: OwnPictureSchema }),
])

/** What every layer may say, whatever its kind. The kind decides what else must be said. */
export const LayerSchema = z
  .looseObject({
    kind: OwnedNameSchema,
    /** Its kind, where the film does not say. */
    name: NameSchema.optional(),
    /** In shares of the picture. Without it, the layer fills the picture. */
    area: z
      .strictObject({ left: ShareSchema, top: ShareSchema, width: ShareSchema, height: ShareSchema })
      .refine(({ left, width }) => left + width <= 1, 'it is wider than the picture has room for')
      .refine(({ top, height }) => top + height <= 1, 'it is taller than the picture has room for')
      .optional(),
    mask: MaskSchema.optional(),
    /** Which of the film's renderers draws it, where several could. */
    renderer: NameSchema.optional(),
    note,
  })
  .meta({ id: 'Layer' })
export type Layer = z.infer<typeof LayerSchema>

const BeatSchema = z.strictObject({
  /** A cue marked in the shot's narration, or `start`. */
  cue: NameSchema,
  plusSeconds: z.number().optional(),
  actions: z.array(ActionSchema).min(1).readonly(),
  note,
})

const ShotSchema = z.strictObject({
  id: NameSchema,
  /** From back to front. None at all is a title card. */
  layers: z.array(LayerSchema),
  /** Key into the words file. Sentences never appear in a shot. Leave it out for a shot without a voice. */
  say: WordsKeySchema.optional(),
  /** The least time the shot lasts. */
  seconds: z.number().positive().optional(),
  /** Where controls stand before the first beat, if not where they usually do. */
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
