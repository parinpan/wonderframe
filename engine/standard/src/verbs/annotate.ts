import { AnchorSchema, defineVerb, WordsKeySchema } from '@wonderframe/core'
import { z } from 'zod'

/** Puts words, from the words file, beside something. */
export default defineVerb({
  data: z.strictObject({
    target: AnchorSchema,
    words: WordsKeySchema,
    side: z.enum(['left', 'right', 'above', 'below']),
    seconds: z.number().positive().optional(),
  }),
  play({ target, words, side, seconds }, score) {
    const text = score.words(words)
    const endFrame = score.heard + score.framesFor(seconds ?? score.pacing.labelSeconds)
    if (text) score.label({ target, text, side, startFrame: score.heard, endFrame })
  },
})
