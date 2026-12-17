import { z } from 'zod'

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
  }),
  colour: z.strictObject({ ink: ColourSchema, paper: ColourSchema, stress: ColourSchema }),
  finish: z.strictObject({ grain: z.number(), vignette: z.number() }),
  narrationVolume: z.number(),
})

export type Profile = z.infer<typeof ProfileSchema>

export interface Rectangle {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Where a subject may sit: the safe area, less the room captions need. */
export function pictureArea({ frame, type }: Profile): Rectangle {
  const captions = Math.ceil(type.captionPx * type.captionLineHeight * type.captionLines + type.captionPx * 0.6)
  const { left, top, width, height } = frame.safeArea
  return { left, top: top + captions, width, height: height - captions }
}
