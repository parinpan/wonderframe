import { defineVerb, NameSchema } from '@wonderframe/core'
import { snapWith } from '@wonderframe/standard'
import { z } from 'zod'
import acting from './acting.json'
import { hold } from './perform'

const { seconds, bounce, pose } = acting.delight

/** Pleased by something, and stays so. */
export default defineVerb({
  data: z.strictObject({ who: NameSchema }),
  play({ who }, score) {
    const { heard } = score
    const length = score.framesFor(seconds)
    const arriving = snapWith(bounce)
    hold(score, who, pose, (frame) => arriving((frame - heard) / length))
    score.control(`${who}.head-tilt`).layer(() => 0, { frame: heard, length })
  },
})
