import type { NarrationProvider, SpeechRequest, SpokenAudio } from './provider'

/** Calibrated on the first recorded episode, so estimates lean slightly long. */
const SECONDS_PER_CHARACTER = 0.07
const PAUSE_SECONDS: Readonly<Record<string, number>> = { '.': 0.4, '?': 0.4, '!': 0.4, ',': 0.18, ':': 0.25 }

/** Silent, offline timing for layout work before a voice is recorded. */
export class EstimateProvider implements NarrationProvider {
  readonly name = 'estimate'
  readonly fingerprint = `${SECONDS_PER_CHARACTER}:${JSON.stringify(PAUSE_SECONDS)}`

  async speak({ text }: SpeechRequest): Promise<SpokenAudio> {
    const characterStartSeconds: number[] = []
    const characterEndSeconds: number[] = []
    let elapsed = 0
    Array.from({ length: text.length }, (_, index) => text.charAt(index)).forEach((character, index) => {
      characterStartSeconds.push(elapsed)
      const pause = index < text.length - 1 ? (PAUSE_SECONDS[character] ?? 0) : 0
      elapsed += SECONDS_PER_CHARACTER + pause
      characterEndSeconds.push(elapsed)
    })
    return { mp3: null, characterStartSeconds, characterEndSeconds }
  }
}
