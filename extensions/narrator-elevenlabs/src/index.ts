import type { Narrator } from '@wonderframe/core'
import { ElevenLabs, type VoiceDirection } from './elevenlabs'

export { ElevenLabs, type VoiceDirection } from './elevenlabs'

/** The key and the voice come from the environment, so neither is ever written into a project. */
export function elevenLabs(direction: VoiceDirection): Narrator {
  const { ELEVENLABS_API_KEY: apiKey, ELEVENLABS_VOICE_ID: voiceId } = process.env
  return new ElevenLabs({ apiKey, voiceId }, direction)
}
