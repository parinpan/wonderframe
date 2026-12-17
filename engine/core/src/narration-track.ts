import { z } from 'zod'

export const SceneSpeechSchema = z
  .strictObject({
    text: z.string().min(1),
    /** Identifies the exact request that produced this take. */
    requestHash: z.string().min(1),
    /** Relative to the project's folder; null when timing is only estimated. */
    audioFile: z.string().nullable(),
    durationSeconds: z.number().positive(),
    characterStartSeconds: z.array(z.number().nonnegative()),
    characterEndSeconds: z.array(z.number().nonnegative()),
  })
  .refine(
    (speech) =>
      speech.characterStartSeconds.length === speech.text.length &&
      speech.characterEndSeconds.length === speech.text.length,
    'every character needs a start and end time',
  )

export const NarrationTrackSchema = z.strictObject({
  /** The narrator extension that spoke it. */
  provider: z.string().min(1),
  scenes: z.record(z.string(), SceneSpeechSchema),
})

export type SceneSpeechData = z.infer<typeof SceneSpeechSchema>
export type NarrationTrack = z.infer<typeof NarrationTrackSchema>

/** Some words, and when they are said. */
export interface SpokenText {
  readonly text: string
  readonly startSeconds: number
  readonly endSeconds: number
}

/** Time for the last sound to fade after its letter ends. */
const VOICE_RELEASE_SECONDS = 0.15
const PAUSE = /[.,:;?!]$/

/** In characters. */
export interface PhraseLength {
  readonly longest: number
  /** Shorter phrases run on to the next pause rather than flashing past. */
  readonly shortest: number
}

interface Span {
  readonly start: number
  readonly end: number
}

/** One scene's recorded speech, and the questions a film asks of it. */
export class SceneSpeech {
  constructor(private readonly data: SceneSpeechData) {}

  /**
   * When the voice stops. Recordings end in up to a second of silence, timed as
   * part of the closing punctuation, which scenes must not mistake for speech.
   */
  get durationSeconds(): number {
    const lastLetter = this.data.text.search(/[\p{L}\p{N}][^\p{L}\p{N}]*$/u)
    const lastLetterEnd = this.data.characterEndSeconds[lastLetter] ?? this.data.durationSeconds
    return Math.min(lastLetterEnd + VOICE_RELEASE_SECONDS, this.data.durationSeconds)
  }

  get audioFile(): string | null {
    return this.data.audioFile
  }

  secondsAt(characterIndex: number): number {
    const seconds = this.data.characterStartSeconds[characterIndex]
    if (seconds === undefined) throw new Error(`no speech at character ${characterIndex}`)
    return seconds
  }

  /** Every spoken word with its timing. Punctuation stays attached. */
  words(): SpokenText[] {
    return Array.from(this.data.text.matchAll(/\S+/g), (word) => this.phrase(word.index, word.index + word[0].length))
  }

  /** Breaks where the narrator pauses, then splits long phrases into even lines. */
  captionPhrases({ longest, shortest }: PhraseLength): SpokenText[] {
    const words = Array.from(
      this.data.text.matchAll(/\S+/g),
      (word): Span => ({
        start: word.index,
        end: word.index + word[0].length,
      }),
    )
    const phrases: Span[][] = []
    let current: Span[] = []
    for (const word of words) {
      current.push(word)
      const length = word.end - (current[0]?.start ?? word.start)
      if (length >= shortest && PAUSE.test(this.data.text.slice(word.start, word.end))) {
        phrases.push(current)
        current = []
      }
    }
    if (current.length > 0) phrases.push(current)
    return phrases.flatMap((phrase) => evenLines(phrase, longest)).map(({ start, end }) => this.phrase(start, end))
  }

  private phrase(start: number, end: number): SpokenText {
    return {
      text: this.data.text.slice(start, end),
      startSeconds: this.secondsAt(start),
      endSeconds: Math.min(this.data.characterEndSeconds[end - 1] ?? Infinity, this.durationSeconds),
    }
  }
}

/** The fewest lines that fit, with the narrowest width that still gives that few. */
function evenLines(words: readonly Span[], longest: number): Span[] {
  const fewest = wrap(words, longest).length
  // Nothing is wider than its own words, however long a profile lets a line be.
  let width = Math.min(longest, (words.at(-1)?.end ?? 0) - (words[0]?.start ?? 0))
  while (width > 1 && wrap(words, width - 1).length === fewest) width -= 1
  return wrap(words, width)
}

function wrap(words: readonly Span[], width: number): Span[] {
  const lines: Span[] = []
  for (const word of words) {
    const line = lines.at(-1)
    if (line && word.end - line.start <= width) lines[lines.length - 1] = { start: line.start, end: word.end }
    else lines.push(word)
  }
  return lines
}
