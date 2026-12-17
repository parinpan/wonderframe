import { ControlSchema, defineVerb } from '@wonderframe/core'
import { wander } from '@wonderframe/standard'
import { z } from 'zod'

/** Lets a light waver, as a flame does. Two at once, one slow and one quick, look more alive than one. */
export default defineVerb({
  data: z.strictObject({
    target: ControlSchema,
    /** How far it strays, as a share of its usual strength. */
    by: z.number().positive(),
    /** About how long passes between one waver and the next. */
    seconds: z.number().positive(),
    /** Any number. Two with the same one waver together. */
    seed: z.number(),
  }),
  play({ target, by, seconds, seed }, score) {
    const period = score.framesFor(seconds)
    score.control(target).layer((frame) => 1 + by * wander(frame, period, seed))
  },
})
