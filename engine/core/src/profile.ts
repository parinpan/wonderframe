import { z } from 'zod'
import { OwnedNameSchema } from './action'
import { lookUp, NameSchema } from './names'
import { MeaningIdSchema, ResourceIdSchema } from './resource'

const ColourSchema = z.string().regex(/^#[0-9a-f]{6}$/)
const ShareSchema = z.number().min(0).max(1)

/**
 * A creative standard a project may choose: how films look, move and read. Every film needs the first four fields.
 * The rest is needed only by films that use it, and a film that does is told which parts are missing. The engine has no
 * taste of its own to fall back on.
 *
 * Sizes in pixels are for a picture whose shorter side is 1080; `fitProfile` scales them to the format.
 */
export const ProfileSchema = z.strictObject({
  id: NameSchema,
  version: z.string(),
  status: z.enum(['provisional', 'approved']),
  pacing: z.strictObject({
    leadSeconds: z.number(),
    tailSeconds: z.number(),
    /** How early a movement starts, so it is under way when its word is heard. */
    anticipationSeconds: z.number(),
    labelSeconds: z.number(),
    cameraSeconds: z.number(),
    attentionSeconds: z.number(),
    /** The least time a label needs to be read. */
    readingSeconds: z.number(),
    maximumSeconds: z.number().positive(),
  }),
  /** Packs that every film of this look may use. */
  packs: z.array(NameSchema).optional(),
  /** What this look answers a meaning with, such as `staging/tabletop`, when a film asks for that and not for a thing. */
  bindings: z.record(MeaningIdSchema, ResourceIdSchema).optional(),
  /** Used to time words that have not been recorded. */
  speech: z
    .strictObject({
      secondsPerCharacter: z.number().positive(),
      pauseSeconds: z.record(z.string().length(1), z.number()),
      volume: ShareSchema,
    })
    .optional(),
  type: z
    .strictObject({
      family: z.string(),
      captions: z
        .strictObject({
          px: z.number(),
          weight: z.number(),
          lineHeight: z.number(),
          lines: z.int(),
          place: z.enum(['top', 'bottom']),
          /** Space between captions and picture, as a share of the type size. */
          clearance: z.number(),
          /** In characters. Longer phrases are split; shorter ones run on to the next pause. */
          longestPhrase: z.int(),
          shortestPhrase: z.int(),
        })
        .optional(),
      labels: z
        .strictObject({
          px: z.number(),
          weight: z.number(),
          lineHeight: z.number(),
          /** An average letter, as a share of the type size. */
          letterWidth: ShareSchema,
          gapPx: z.number(),
          widthPx: z.number(),
        })
        .optional(),
      /** Words on their own, such as on a title card. */
      titles: z
        .strictObject({
          px: z.number(),
          weight: z.number(),
          lineHeight: z.number(),
          letterWidth: ShareSchema,
          widthPx: z.number(),
        })
        .optional(),
    })
    .optional(),
  colour: z.strictObject({ ink: ColourSchema, paper: ColourSchema, stress: ColourSchema }).optional(),
  /** When a picture stops being clear enough to ship. */
  standards: z
    .strictObject({
      longestStillSeconds: z.number(),
      /** A subject may be this much covered, or this much outside the safe area. */
      mostHidden: ShareSchema,
      mostOutside: ShareSchema,
      smallestSubjectPx: z.number(),
      smallestGapPx: z.number(),
      /** How much of a label may lie over what the camera is showing. */
      mostCovering: ShareSchema,
    })
    .optional(),
  /** By kind of layer, what its films may ask for by name. Only that kind reads it. */
  layers: z.record(OwnedNameSchema, z.unknown()).default({}),
  /** By extension, such as `renderer-ink`, whatever it needs to draw this look. Only that extension reads it. */
  extensions: z.record(NameSchema, z.unknown()).default({}),
  note: z.string().optional(),
})

export type Profile = z.infer<typeof ProfileSchema>

/** What a profile says about one extension. Saying nothing, or something else than it needs, is an error. */
export function partOf<Part>({ id, extensions }: Profile, extension: string, schema: z.ZodType<Part>): Part {
  const told = lookUp(extensions, extension)
  if (told === undefined) throw new Error(`the profile "${id}" says nothing about ${extension}, which this film uses`)
  const part = schema.safeParse(told)
  if (part.success) return part.data
  throw new Error(`the profile "${id}" is wrong about ${extension}:\n${z.prettifyError(part.error)}`)
}
