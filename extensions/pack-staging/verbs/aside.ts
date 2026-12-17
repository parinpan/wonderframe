import { defineVerb, NameSchema } from '@wonderframe/core'
import { z } from 'zod'

/** Keeps the subject away from where its framing puts it, for the whole shot, to make room for something else. */
export default defineVerb({
  data: z.strictObject({
    stage: NameSchema,
    /** Picture widths to the right. */
    across: z.number(),
    /** Picture heights upwards. */
    up: z.number(),
  }),
  play({ stage, across, up }, score) {
    // The subject goes one way when the camera goes the other.
    score.control(`${stage}.across`).layer(() => -across)
    score.control(`${stage}.up`).layer(() => -up)
  },
})
