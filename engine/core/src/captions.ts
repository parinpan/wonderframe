import { SceneSpeech, type SceneSpeechData } from './narration-track'
import type { Rectangle } from './rectangle'
import { captionArea, type Style } from './style'

/** Seconds from the start of the shot. */
export interface CaptionWord {
  readonly text: string
  readonly startSeconds: number
}

/** What is read at one time, from when its first word is said to when its last one ends. */
export interface CaptionPhrase {
  readonly words: readonly CaptionWord[]
  readonly startSeconds: number
  readonly endSeconds: number
}

/** Everything a skin needs to write what is said. Only how it looks is left to choose. */
export interface Captions {
  readonly area: Rectangle
  readonly phrases: readonly CaptionPhrase[]
}

/** `spokenAt` is when the voice begins, in seconds from the start of the shot. */
export function layOutCaptions(data: SceneSpeechData, spokenAt: number, style: Style): Captions {
  const speech = new SceneSpeech(data)
  const words = speech.words()
  const { longestPhrase: longest, shortestPhrase: shortest } = style.type.captions
  return {
    area: captionArea(style),
    phrases: speech.captionPhrases({ longest, shortest }).map(({ startSeconds, endSeconds }) => ({
      startSeconds: spokenAt + startSeconds,
      endSeconds: spokenAt + endSeconds,
      words: words
        .filter((word) => word.startSeconds >= startSeconds && word.startSeconds < endSeconds)
        .map(({ text, startSeconds: said }) => ({ text, startSeconds: spokenAt + said })),
    })),
  }
}
