import { z } from 'zod'
import type { Rectangle } from './rectangle'

const ColourSchema = z.string().regex(/^#[0-9a-f]{6}$/)

/** Everything about a look that Blender does not own. Its materials, lights and lenses live in its Python package. */
export const ProfileSchema = z.strictObject({
  id: z.string(),
  version: z.string(),
  status: z.enum(['provisional', 'approved']),
  /** The Python package with this profile's `Look`. */
  blenderPackage: z.string(),
  framings: z.array(z.string()).min(1),
  frame: z.strictObject({
    width: z.int(),
    height: z.int(),
    fps: z.int(),
    safeArea: z.strictObject({ left: z.int(), top: z.int(), width: z.int(), height: z.int() }),
  }),
  pacing: z.strictObject({
    leadSeconds: z.number(),
    tailSeconds: z.number(),
    /** How early a movement starts, so it is under way when its word is heard. */
    anticipationSeconds: z.number(),
    labelSeconds: z.number(),
    cameraSeconds: z.number(),
    attentionSeconds: z.number(),
    longestStillSeconds: z.number(),
    /** The least time a label needs to be read. */
    readingSeconds: z.number(),
  }),
  length: z.strictObject({ targetSeconds: z.number(), maximumSeconds: z.number() }),
  type: z.strictObject({
    family: z.string(),
    captionPx: z.number(),
    captionWeight: z.number(),
    captionLineHeight: z.number(),
    captionLines: z.int(),
    labelPx: z.number(),
    labelWeight: z.number(),
    labelLineHeight: z.number(),
  }),
  colour: z.strictObject({ ink: ColourSchema, paper: ColourSchema, stress: ColourSchema }),
  finish: z.strictObject({ grain: z.number(), vignette: z.number() }),
  narrationVolume: z.number(),
})

export type Profile = z.infer<typeof ProfileSchema>

/** The strip at the top of the safe area that belongs to captions. */
export function captionArea({ frame, type }: Profile): Rectangle {
  const { left, top, width } = frame.safeArea
  return { left, top, width, height: type.captionPx * type.captionLineHeight * type.captionLines }
}

/** Space between the captions and the picture, as a share of the caption size. */
const CAPTION_CLEARANCE = 0.6

/** Where a subject may sit: the safe area, less the room captions need. */
export function pictureArea(profile: Profile): Rectangle {
  const { left, top, width, height } = profile.frame.safeArea
  const captions = Math.ceil(captionArea(profile).height + profile.type.captionPx * CAPTION_CLEARANCE)
  return { left, top: top + captions, width, height: height - captions }
}
