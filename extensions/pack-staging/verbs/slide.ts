import { ControlSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'

/** Keeps something moving along at a steady speed, for as long as the shot lasts, as a cloud crosses the sky. */
export default defineVerb({
  data: z.strictObject({
    target: ControlSchema,
    /** Where it is on the beat, in the control's own units. */
    from: z.number(),
    /** How far it goes in a second, in the same units. */
    perSecond: z.number(),
  }),
  play({ target, from, perSecond }, score) {
    const { fps, heard } = score
    score.control(target).layer((frame) => from + (perSecond * (frame - heard)) / fps)
  },
})
