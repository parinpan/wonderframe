import type { Narrator } from '@wonderframe/core'
import { ElevenLabs, VoiceDirectionSchema } from './elevenlabs'

export { ElevenLabs, type VoiceDirection } from './elevenlabs'

const ID = 'narrator-elevenlabs'

const elevenLabs: Narrator = {
  id: ID,
  /** The key and the voice come from the environment, so neither is ever written into a project or a profile. */
  start({ profile }) {
    const direction = VoiceDirectionSchema.safeParse(profile.looks[ID])
    if (!direction.success) throw new Error(`the profile "${profile.id}" does not say how it sounds in ${ID}`)
    const { ELEVENLABS_API_KEY: apiKey, ELEVENLABS_VOICE_ID: voiceId } = process.env
    return new ElevenLabs({ apiKey, voiceId }, direction.data)
  },
}

export default elevenLabs
