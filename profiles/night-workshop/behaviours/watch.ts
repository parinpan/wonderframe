import { defineVerb, NameSchema, PartSchema, type Place } from '@wonderframe/core'
import { z } from 'zod'
import acting from './acting.json'
import { hold } from './perform'

const { head, body, brows, leans, farthestDegrees, ...timing } = acting.watch

/** He follows something as it moves: first with his brows, then with his head, and last with his body. */
export default defineVerb({
  data: z.strictObject({
    who: NameSchema,
    on: PartSchema,
    /** How far back his head tips to see it, in degrees. Less than 0 looks down. */
    nod: z.number(),
  }),
  play({ who, on, nod }, score) {
    const [headLate, bodyLate] = [score.framesFor(timing.headLateSeconds), score.framesFor(timing.bodyLateSeconds)]
    const place = score.place(on, { lateFrames: Math.max(headLate, bodyLate), seenFrom: who })
    const look = (frame: number) => bearing(place(frame))
    hold(score, who, head, (frame) => look(frame - headLate))
    hold(score, who, body, (frame) => look(frame - bodyLate))
    hold(score, who, brows, look)
    hold(score, who, { ...leans, 'head-nod': nod }, () => 1)
  },
})

/** How far he would turn to face a place, in degrees to his left. He faces -Y. */
function bearing([x, y]: Place): number {
  const turn = (Math.atan2(x, -y) * 180) / Math.PI
  return Math.max(-farthestDegrees, Math.min(farthestDegrees, turn))
}
