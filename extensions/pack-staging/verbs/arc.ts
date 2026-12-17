import { defineVerb, NameSchema } from '@wonderframe/core'
import { settle } from '@wonderframe/standard'
import { z } from 'zod'

/**
 * Carries the camera slowly around its subject for the whole shot. It is already moving when the shot begins, and has
 * not stopped when it ends, so that a cut never shows it start.
 */
export default defineVerb({
  data: z.strictObject({
    stage: NameSchema,
    /** Around the subject, to the right. */
    degrees: z.number(),
    /** Up and over it, in degrees. */
    rise: z.number(),
    /** How much nearer it comes, as a share of the distance. */
    closer: z.number().lt(1),
    /** How long before the shot it set off, and how long after it arrives. */
    beyondSeconds: z.number().positive(),
  }),
  play({ stage, degrees, rise, closer, beyondSeconds }, score) {
    const beyond = score.framesFor(beyondSeconds)
    const gone = (frame: number, { durationInFrames }: { readonly durationInFrames: number }) => {
      const share = (at: number) => settle((at + beyond) / (durationInFrames + 2 * beyond))
      return share(frame) - share(0)
    }
    score.control(`${stage}.orbit`).layer((frame, shot) => degrees * gone(frame, shot))
    score.control(`${stage}.rise`).layer((frame, shot) => rise * gone(frame, shot))
    score.control(`${stage}.distance`).layer((frame, shot) => 1 - closer * gone(frame, shot))
  },
})
