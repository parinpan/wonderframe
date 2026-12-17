import { defineVerb, NameSchema } from '@wonderframe/core'
import { z } from 'zod'
import acting from './acting.json'
import { blinkOf, hold, lids } from './perform'

/** Once on the beat, or some time before the shot ends. */
export default defineVerb({
  data: z.strictObject({ who: NameSchema, beforeEndSeconds: z.number().positive().optional() }),
  play({ who, beforeEndSeconds }, score) {
    const { heard } = score
    const blink = blinkOf(score)
    const before = beforeEndSeconds === undefined ? undefined : score.framesFor(beforeEndSeconds)
    hold(score, who, lids(acting.blink.by), (frame, { durationInFrames }) =>
      blink(frame - (before === undefined ? heard : durationInFrames - before)),
    )
  },
})
