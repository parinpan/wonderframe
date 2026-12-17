import { AnchorSchema, defineVerb, FramingSchema } from '@wonderframe/core'
import { z } from 'zod'
import settle from '../curves/settle'

/** Travels to a new view during a shot. */
export default defineVerb({
  data: z.strictObject({ on: AnchorSchema, framing: FramingSchema, seconds: z.number().positive().optional() }),
  play({ on, framing, seconds }, { early, pacing, framesFor, stage }) {
    stage.travel({ on, framing }, { frame: early, length: framesFor(seconds ?? pacing.cameraSeconds) }, settle)
  },
})
