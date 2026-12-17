import { ControlSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'

/**
 * Keeps something turning at a steady speed, for as long as the shot lasts. With `fadesSeconds`, it loses that speed
 * after the beat and coasts to a stop, so a wheel may idle until its real movement takes over.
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
    const fades = fadesSeconds === undefined ? undefined : score.framesFor(fadesSeconds)
    score.control(target).layer((frame) => {
      const since = frame - heard
      const turning = fades === undefined ? since : fades * coasted(since / fades)
      return from + (degreesPerSecond * turning) / fps
    })
  },
})

/**
 * How far something has gone that had full speed until 0 and has none left from 1 on, where 1 is as far as it would
 * have gone by then. Its speed leaves as gently as the curve `settle` does, and this adds that speed up.
 */
function coasted(share: number): number {
  if (share <= 0) return share
  const t = Math.min(1, share)
  return t - t ** 4 * (t * (t - 3) + 2.5)
}
