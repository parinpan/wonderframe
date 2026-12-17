import { AnchorSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'

/** Opens something the way its contract says, such as `cutaway`. */
export default defineVerb({
  data: z.strictObject({ target: AnchorSchema, as: z.string(), seconds: z.number().positive().optional() }),
  play({ target, as, seconds }, score) {
    const way = score.stage.wayToReveal(target, as)
    if (!way) return
    const control = score.control(way.target)
    control.move({
      frame: score.early,
      length: score.framesFor(seconds ?? control.seconds),
      to: control.at(way.to),
      curve: score.curve(control.ease),
    })
  },
})
