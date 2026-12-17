import { ControlSchema, defineVerb } from '@wonderframe/core'
import { settle } from '@wonderframe/standard'
import { z } from 'zod'

/**
 * Keeps something turning at a steady speed, for as long as the shot lasts. With `fadesSeconds`, the turning dies away
 * after the beat, and leaves the thing at `from`: so a wheel may idle until its real movement takes over.
 */
export default defineVerb({
  data: z.strictObject({
    target: ControlSchema,
    /** Where it is on the beat. */
    from: z.number(),
    degreesPerSecond: z.number(),
    fadesSeconds: z.number().positive().optional(),
  }),
  play({ target, from, degreesPerSecond, fadesSeconds }, score) {
    const { fps, heard } = score
    const fades = fadesSeconds === undefined ? Number.POSITIVE_INFINITY : score.framesFor(fadesSeconds)
    score.control(target).layer((frame) => {
      const since = frame - heard
      return from + ((degreesPerSecond * since) / fps) * (1 - settle(Math.max(0, since / fades)))
    })
  },
})
