import { AnchorSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'
import run from './run'

/** Opens something the way its contract says, such as `cutaway`. */
export default defineVerb({
  data: z.strictObject({ target: AnchorSchema, as: z.string(), seconds: z.number().positive().optional() }),
  play({ target, as, seconds }, score) {
    const way = score.stage.wayToReveal(target, as)
    if (!way) return
    run.play({ ...way, seconds }, score)
  },
})
