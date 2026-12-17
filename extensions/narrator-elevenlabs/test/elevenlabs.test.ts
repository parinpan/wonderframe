import type { ExtensionContext } from '@wonderframe/core'
import { expect, it } from 'vitest'
import narration, { ElevenLabs } from '../src'

const signal = new AbortController().signal
const request = { text: 'Hi.', previousText: '', nextText: 'More.' }
const direction = {
  modelId: 'any',
  seed: 1,
  settings: { stability: 0.5, similarityBoost: 0.5, style: 0, speakerBoost: false, speed: 1 },
}

// Shape from the ElevenLabs "create speech with timing" reference.
const reply = (text: string) => ({
  audio_base64: Buffer.from('sound').toString('base64'),
  alignment: {
    characters: [...text],
    character_start_times_seconds: [...text].map((_, index) => index / 10),
    character_end_times_seconds: [...text].map((_, index) => (index + 1) / 10),
  },
  normalized_alignment: null,
})
const narrator = (respond: (url: string, init?: RequestInit) => Response) =>
  new ElevenLabs({ apiKey: 'test-key', voiceId: 'voice' }, direction, async (url, init) => respond(String(url), init))

it('sends only narration and settings, and returns audio with timing', async () => {
  let sent: { url: string; body: unknown } | undefined
  const spoken = await narrator((url, init) => {
    sent = { url, body: JSON.parse(String(init?.body)) }
    return Response.json(reply('Hi.'))
  }).speak(request, signal)
  expect(sent?.url).toBe(
    'https://api.elevenlabs.io/v1/text-to-speech/voice/with-timestamps?output_format=mp3_44100_128',
  )
  expect(Object.keys(sent?.body as object).sort()).toEqual(['model_id', 'next_text', 'seed', 'text', 'voice_settings'])
  expect(sent?.body).toMatchObject({ voice_settings: { similarity_boost: 0.5, use_speaker_boost: false } })
  expect(Buffer.from(spoken.audio).toString()).toBe('sound')
  expect(spoken.characterEndSeconds).toEqual([0.1, 0.2, 0.3])
})

it('reports a refusal without leaking the key', async () => {
  const refusal = narrator(() => new Response('quota exceeded', { status: 401 })).speak(request, signal)
  await expect(refusal).rejects.toThrow(/401.*quota exceeded/)
  await expect(refusal).rejects.not.toThrow(/test-key/)
})

it('rejects timing for different text', async () => {
  await expect(narrator(() => Response.json(reply('Ho!'))).speak(request, signal)).rejects.toThrow(/different text/)
})

it('asks for a key only when it has to speak', async () => {
  const keyless = new ElevenLabs({ apiKey: undefined, voiceId: undefined }, direction)
  await expect(keyless.speak(request, signal)).rejects.toThrow(/ELEVENLABS_API_KEY/)
})

it('will not start for a profile that does not say how it should sound', () => {
  const start = (extensions: object) => () =>
    narration.start({ root: '', cacheFolder: '', profile: { id: 'quiet', extensions } } as unknown as ExtensionContext)
  expect(start({})).toThrow('"quiet" says nothing about narrator-elevenlabs')
  expect(start({ 'narrator-elevenlabs': { ...direction, speed: 2 } })).toThrow(
    '"quiet" is wrong about narrator-elevenlabs',
  )
  expect(start({ 'narrator-elevenlabs': direction })).not.toThrow()
})
