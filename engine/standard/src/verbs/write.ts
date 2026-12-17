import { defineVerb, WordsKeySchema } from '@wonderframe/core'
import { z } from 'zod'

/** Writes words on their own, from the words file, as on a title card. */
export default defineVerb({
  data: z.strictObject({
    words: WordsKeySchema,
    at: z.enum(['top', 'middle', 'bottom']),
    seconds: z.number().positive(),
  }),
  play({ words, at, seconds }, score) {
    const text = score.words(words)
    const endFrame = score.heard + score.framesFor(seconds)
    if (text) score.write({ text, place: at, startFrame: score.heard, endFrame })
  },
})
