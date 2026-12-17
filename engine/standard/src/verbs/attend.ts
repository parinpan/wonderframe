import { AnchorSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'
import settle from '../curves/settle'
import { stagePen } from '../stage/pen'

/** Moves the viewer's eye, however the profile does that. */
export default defineVerb({
  data: z.strictObject({ target: AnchorSchema }),
  play({ target }, score) {
    const { early, pacing, framesFor } = score
    stagePen(score, target)?.attend(target, { frame: early, length: framesFor(pacing.attentionSeconds) }, settle)
  },
})
