import { z } from 'zod'

const ColourSchema = z.string().regex(/^#[0-9a-f]{6}$/)
const ShareSchema = z.number().min(0).max(1)

/**
 * A creative standard a project may choose: how films look, move and read. Every choice is spelled out, because
 * the engine has no taste of its own to fall back on.
 *
 * Sizes in pixels are for a picture whose shorter side is 1080; `fitProfile` scales them to the format.
 */
export const ProfileSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  version: z.string(),
  status: z.enum(['provisional', 'approved']),
  /** By extension id, whatever that extension needs to draw this look. Only that extension reads it. */
  looks: z.record(z.string(), z.unknown()),
  /** Names a shot may ask the camera for. */
  framings: z.array(z.string()).min(1),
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
  /** Used to time words that have not been recorded. */
  speech: z.strictObject({
    secondsPerCharacter: z.number().positive(),
    pauseSeconds: z.record(z.string().length(1), z.number()),
    volume: ShareSchema,
  }),
  type: z.strictObject({
    family: z.string(),
    captions: z.strictObject({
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
    }),
    labels: z.strictObject({
      px: z.number(),
      weight: z.number(),
      lineHeight: z.number(),
      /** An average letter, as a share of the type size. */
      letterWidth: ShareSchema,
      gapPx: z.number(),
      widthPx: z.number(),
    }),
    /** Words on their own, such as on a title card. Only for a profile whose films write them. */
    titles: z
      .strictObject({
        px: z.number(),
        weight: z.number(),
        lineHeight: z.number(),
        letterWidth: ShareSchema,
        widthPx: z.number(),
      })
      .optional(),
  }),
  colour: z.strictObject({ ink: ColourSchema, paper: ColourSchema, stress: ColourSchema }),
  /** When a picture stops being clear enough to ship. */
  standards: z.strictObject({
    longestStillSeconds: z.number(),
    /** A subject may be this much covered, or this much outside the safe area. */
    mostHidden: ShareSchema,
    mostOutside: ShareSchema,
    smallestSubjectPx: z.number(),
    smallestGapPx: z.number(),
    /** How much of a label may lie over what the camera is showing. */
    mostCovering: ShareSchema,
  }),
})

export type Profile = z.infer<typeof ProfileSchema>
