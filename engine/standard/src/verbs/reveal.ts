import { CurveNameSchema, defineVerb, PartSchema } from '@wonderframe/core'
import { z } from 'zod'
import { stagePen } from '../stage/pen'
import run from './run'

/** Opens something the way its definition says, such as `cutaway`. */
export default defineVerb({
  data: z.strictObject({
    target: PartSchema,
    as: z.string(),
    seconds: z.number().positive().optional(),
    curve: CurveNameSchema.optional(),
  }),
  play({ target, as, seconds, curve }, score) {
    const way = stagePen(score, target)?.wayToReveal(target, as)
    if (!way) return
    run.play({ ...way, seconds, curve }, score)
  },
})
