import type { SceneSpeechData } from './narration-track'
import type { Profile } from './profile'

/** Silent timing for words nobody has recorded yet, at the pace the profile expects of a voice. */
export function estimateSpeech(
  text: string,
  { secondsPerCharacter, pauseSeconds }: Profile['speech'],
): SceneSpeechData {
  const characterStartSeconds: number[] = []
  const characterEndSeconds: number[] = []
  let elapsed = 0
  for (let index = 0; index < text.length; index += 1) {
    characterStartSeconds.push(elapsed)
    const isLast = index === text.length - 1
    elapsed += secondsPerCharacter + (isLast ? 0 : (pauseSeconds[text.charAt(index)] ?? 0))
    characterEndSeconds.push(elapsed)
  }
  return {
    text,
    requestHash: 'estimate',
    audioFile: null,
    durationSeconds: elapsed,
    characterStartSeconds,
    characterEndSeconds,
  }
}
