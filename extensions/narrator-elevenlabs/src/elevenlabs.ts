import type { NarratorSession, SpeechRequest, SpokenAudio } from '@wonderframe/core'
import { z } from 'zod'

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

/** What a profile puts under `looks['narrator-elevenlabs']`: how the voice should sound. There is no default. */
export const VoiceDirectionSchema = z.strictObject({
  modelId: z.string(),
  seed: z.int(),
  settings: z.strictObject({
    stability: z.number(),
    similarityBoost: z.number(),
    style: z.number(),
    speakerBoost: z.boolean(),
    speed: z.number(),
  }),
})
export type VoiceDirection = z.infer<typeof VoiceDirectionSchema>

export interface Credentials {
  readonly apiKey: string | undefined
  readonly voiceId: string | undefined
}

/** Speaks through ElevenLabs. Sends narration text only, and never logs the key. */
export class ElevenLabs implements NarratorSession {
  readonly id = 'elevenlabs'
  readonly fingerprint: string

  constructor(
    private readonly credentials: Credentials,
    private readonly direction: VoiceDirection,
    private readonly fetchUrl: typeof fetch = fetch,
  ) {
    this.fingerprint = JSON.stringify([credentials.voiceId, OUTPUT_FORMAT, direction])
  }

  async speak(request: SpeechRequest, signal: AbortSignal): Promise<SpokenAudio> {
    const { apiKey, voiceId } = this.credentials
    if (!(apiKey && voiceId)) throw new Error('set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env first')
    const { modelId, seed, settings } = this.direction
    const { similarityBoost, speakerBoost, ...others } = settings
    const url = `${ENDPOINT}/${encodeURIComponent(voiceId)}/with-timestamps?output_format=${OUTPUT_FORMAT}`
    const response = await this.fetchUrl(url, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        text: request.text,
        model_id: modelId,
        seed,
        voice_settings: { ...others, similarity_boost: similarityBoost, use_speaker_boost: speakerBoost },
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
      audio: Buffer.from(audio_base64, 'base64'),
      fileType: 'mp3',
      characterStartSeconds: alignment.character_start_times_seconds,
      characterEndSeconds: alignment.character_end_times_seconds,
    }
  }
}
