import { AnchorSchema, defineVerb } from '@wonderframe/core'
import { z } from 'zod'
import settle from '../curves/settle'

/** Moves the viewer's eye, however the profile does that. */
export default defineVerb({
  data: z.strictObject({ target: AnchorSchema }),
  play({ target }, { early, pacing, framesFor, stage }) {
    stage.attend(target, { frame: early, length: framesFor(pacing.attentionSeconds) }, settle)
  },
})
