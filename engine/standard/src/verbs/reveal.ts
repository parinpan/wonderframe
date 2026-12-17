import { AnchorSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'
import { stagePen } from '../stage/pen'
import run from './run'

/** Opens something the way its contract says, such as `cutaway`. */
export default defineVerb({
  data: z.strictObject({ target: AnchorSchema, as: z.string(), seconds: z.number().positive().optional() }),
  play({ target, as, seconds }, score) {
    const way = stagePen(score, target)?.wayToReveal(target, as)
    if (!way) return
    run.play({ ...way, seconds }, score)
  },
})
