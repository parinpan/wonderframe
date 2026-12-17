import { defineVerb, NameSchema, WordsKeySchema } from '@wonderframe/core'
import { snapWith } from '@wonderframe/standard'
import { z } from 'zod'
import acting from './acting.json'
import { blinkOf, hold, lids } from './perform'

const { elsewhere, awe, dip, mouth, share, widen, blinkBy, ...timing } = acting.notice
const { widest, ...opens } = mouth
/** Less than this, and nobody would see that his mouth is open. */
const BARELY = 0.02

/** He is elsewhere, notices something above on the beat's word, and is struck by it on another. */
export default defineVerb({
  data: z.strictObject({
    who: NameSchema,
    /** A cue in the same shot. */
    struckOn: WordsKeySchema,
  }),
  play({ who, struckOn }, score) {
    const noticed = score.heard
    const struckAt = score.frameOf(struckOn)
    const [lifting, striking, dipping] = [timing.liftSeconds, timing.strikeSeconds, timing.dipSeconds].map((seconds) =>
      score.framesFor(seconds),
    ) as [number, number, number]
    const [rising, falling, blink] = [snapWith(timing.liftBounce), snapWith(timing.strikeBounce), blinkOf(score)]
    const blinks = [
      noticed - score.framesFor(timing.blinkBeforeSeconds),
      struckAt + score.framesFor(timing.blinkAfterSeconds),
    ]
    const lifted = (frame: number) => rising((frame - noticed) / lifting)
    const struck = (frame: number) => falling((frame - struckAt) / striking)

    hold(score, who, elsewhere, (frame) => 1 - lifted(frame))
    hold(score, who, awe, (frame) => share * lifted(frame) + (1 - share) * struck(frame))
    hold(score, who, dip, (frame) => dipOf(frame - noticed, dipping))
    hold(score, who, lids(blinkBy), (frame) => Math.max(...blinks.map((at) => blink(frame - at))))
    hold(score, who, lids(widen), struck)
    for (const [control, { from, by }] of Object.entries(opens)) {
      hold(score, who, { [control]: 1 }, (frame) =>
        struck(frame) > BARELY ? from + by * Math.min(widest, struck(frame)) : 0,
      )
    }
    // Only these two count as something happening. The rest goes with them.
    const head = score.control(`${who}.head-nod`)
    head.layer(() => 0, { frame: noticed, length: lifting })
    head.layer(() => 0, { frame: struckAt, length: striking })
  },
})

/** A small dip before a big move. It peaks at 1, and is over when the move begins. */
function dipOf(since: number, length: number): number {
  const share = Math.max(0, Math.min(1, (since + length) / length))
  return Math.sin(Math.PI * share) ** 1.5
}
