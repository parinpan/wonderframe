import { ControlSchema, CurveNameSchema, defineVerb, PositionSchema } from '@wonderframe/core'
import { z } from 'zod'

/** Works a control to a named position. Its contract says how long that takes and how, unless the action does. */
export default defineVerb({
  data: z.strictObject({
    target: ControlSchema,
    to: PositionSchema,
    seconds: z.number().positive().optional(),
    curve: CurveNameSchema.optional(),
  }),
  play({ target, to, seconds, curve }, score) {
    const control = score.control(target)
    control.move({
      frame: score.early,
      length: score.framesFor(seconds ?? control.seconds),
      to: control.at(to),
      curve: score.curve(curve ?? control.ease),
    })
  },
})
