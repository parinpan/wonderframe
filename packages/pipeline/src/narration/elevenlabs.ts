import { narratorVoice } from '@wonderframe/style'
import { z } from 'zod'
import type { NarrationProvider, SpeechRequest, SpokenAudio } from './provider'

const ENDPOINT = 'https://api.elevenlabs.io/v1/text-to-speech'
const OUTPUT_FORMAT = 'mp3_44100_128'

const ResponseSchema = z.object({
  audio_base64: z.base64(),
  alignment: z.object({
    characters: z.array(z.string()),
    character_start_times_seconds: z.array(z.number()),
    character_end_times_seconds: z.array(z.number()),
  }),
})

/** Speaks through ElevenLabs. Sends narration text only, and never logs the key. */
export class ElevenLabsProvider implements NarrationProvider {
  readonly name = 'elevenlabs'
  readonly fingerprint: string

  constructor(
    private readonly credentials: { readonly apiKey: string; readonly voiceId: string },
    private readonly fetchUrl: typeof fetch = fetch,
  ) {
    this.fingerprint = JSON.stringify([credentials.voiceId, OUTPUT_FORMAT, narratorVoice])
  }

  async speak(request: SpeechRequest, signal: AbortSignal): Promise<SpokenAudio> {
    const url = `${ENDPOINT}/${encodeURIComponent(this.credentials.voiceId)}/with-timestamps?output_format=${OUTPUT_FORMAT}`
    const response = await this.fetchUrl(url, {
      method: 'POST',
      headers: { 'xi-api-key': this.credentials.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        text: request.text,
        model_id: narratorVoice.modelId,
        seed: narratorVoice.seed,
        voice_settings: narratorVoice.settings,
        previous_text: request.previousText || undefined,
        next_text: request.nextText || undefined,
      }),
      signal,
    })
    if (!response.ok) {
      throw new Error(`ElevenLabs refused the request (${response.status}): ${(await response.text()).slice(0, 400)}`)
    }
    const { audio_base64, alignment } = ResponseSchema.parse(await response.json())
    if (alignment.characters.join('') !== request.text) {
      throw new Error('ElevenLabs timed different text from what was sent, so cues cannot be placed')
    }
    return {
      mp3: Buffer.from(audio_base64, 'base64'),
      characterStartSeconds: alignment.character_start_times_seconds,
      characterEndSeconds: alignment.character_end_times_seconds,
    }
  }
}
