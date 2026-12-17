import { ControlSchema, CurveNameSchema, defineVerb, PositionSchema } from '@wonderframe/core'
import { z } from 'zod'

/** Works a control to a named position. The action says how long that takes and how, unless the control has a default. */
export default defineVerb({
  data: z.strictObject({
    target: ControlSchema,
    to: PositionSchema,
    seconds: z.number().positive().optional(),
    curve: CurveNameSchema.optional(),
  }),
  play({ target, to, seconds, curve }, score) {
    const control = score.control(target)
    const lasting = seconds ?? control.seconds
    const along = curve ?? control.curve
    if (lasting === undefined || along === undefined) {
      score.report(`"${target}" has no usual way to move, so say how many "seconds" and which "curve"`)
      return
    }
    control.move({
      frame: score.early,
      length: score.framesFor(lasting),
      to: control.at(to),
      curve: score.curve(along),
    })
  },
})
