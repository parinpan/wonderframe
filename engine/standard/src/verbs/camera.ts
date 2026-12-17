import { AnchorSchema, defineVerb, FramingSchema } from '@wonderframe/core'
import { z } from 'zod'
import settle from '../curves/settle'
import { stagePen } from '../stage/pen'

/** Travels to a new view during a shot. */
export default defineVerb({
  data: z.strictObject({ on: AnchorSchema, framing: FramingSchema, seconds: z.number().positive().optional() }),
  play({ on, framing, seconds }, score) {
    const { early, pacing, framesFor } = score
    const moment = { frame: early, length: framesFor(seconds ?? pacing.cameraSeconds) }
    stagePen(score, on)?.travel({ on, framing }, moment, settle)
  },
})
