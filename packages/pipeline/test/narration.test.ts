import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { NarrationTrack } from '@wonderframe/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ElevenLabsProvider } from '../src/narration/elevenlabs'
import { Narrator } from '../src/narration/narrator'
import type { NarrationProvider, SpeechRequest } from '../src/narration/provider'
import type { EpisodeFolder } from '../src/workspace'

const signal = new AbortController().signal
const request: SpeechRequest = { text: 'Hi.', previousText: '', nextText: 'More.' }

describe('ElevenLabsProvider', () => {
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
  const provider = (respond: (url: string, init?: RequestInit) => Response) =>
    new ElevenLabsProvider({ apiKey: 'test-key', voiceId: 'voice' }, async (url, init) => respond(String(url), init))

  it('sends only narration and settings, and returns audio with timing', async () => {
    let sent: { url: string; body: unknown } | undefined
    const spoken = await provider((url, init) => {
      sent = { url, body: JSON.parse(String(init?.body)) }
      return Response.json(reply('Hi.'))
    }).speak(request, signal)
    expect(sent?.url).toBe(
      'https://api.elevenlabs.io/v1/text-to-speech/voice/with-timestamps?output_format=mp3_44100_128',
    )
    expect(Object.keys(sent?.body as object).sort()).toEqual([
      'model_id',
      'next_text',
      'seed',
      'text',
      'voice_settings',
    ])
    expect(Buffer.from(spoken.mp3 ?? []).toString()).toBe('sound')
    expect(spoken.characterEndSeconds).toEqual([0.1, 0.2, 0.3])
  })

  it('reports a refusal without leaking the key', async () => {
    const refusal = provider(() => new Response('quota exceeded', { status: 401 })).speak(request, signal)
    await expect(refusal).rejects.toThrow(/401.*quota exceeded/)
    await expect(refusal).rejects.not.toThrow(/test-key/)
  })

  it('rejects timing for different text', async () => {
    await expect(provider(() => Response.json(reply('Ho!'))).speak(request, signal)).rejects.toThrow(/different text/)
  })
})

describe('Narrator', () => {
  let path: string
  beforeEach(async () => {
    path = await mkdtemp(join(tmpdir(), 'wonderframe-'))
  })
  afterEach(() => rm(path, { recursive: true }))

  class CountingProvider implements NarrationProvider {
    readonly name = 'elevenlabs'
    readonly fingerprint = 'v1'
    readonly spoken: string[] = []
    async speak({ text }: SpeechRequest) {
      this.spoken.push(text)
      const times = [...text].map((_, index) => index + 1)
      return { mp3: new TextEncoder().encode(text), characterStartSeconds: times, characterEndSeconds: times }
    }
  }

  function folderWith(...narrations: string[]): EpisodeFolder {
    const narrationFile = join(path, 'narration.json')
    return {
      id: 'test',
      path,
      narrationFile,
      film: () => Promise.reject(new Error('this episode has no film')),
      episode: async () => ({
        id: 'test',
        title: 'Test',
        durationSeconds: 30,
        scenes: narrations.map((narration, index) => ({
          id: `s${index}`,
          template: 'true-scale' as const,
          props: {
            primary: 'earth' as const,
            satellite: 'moon' as const,
            distanceKm: 1,
            distanceLabel: '',
            term: '',
            note: '',
          },
          narration,
          leadInSeconds: 0,
          tailSeconds: 0,
          opening: 'cut' as const,
        })),
      }),
      narration: async (): Promise<NarrationTrack | null> =>
        readFile(narrationFile, 'utf8').then(JSON.parse, () => null),
      facts: async () => ({ facts: [], simplifications: [] }),
    }
  }

  it('pays for a take once, and again only when the words change', async () => {
    const provider = new CountingProvider()
    const narrator = new Narrator(provider)
    await narrator.record(folderWith('One.', 'Two.', 'Three.'), signal)
    expect(provider.spoken).toEqual(['One.', 'Two.', 'Three.'])

    const second = await narrator.record(folderWith('One.', 'Two.', 'Three.'), signal)
    expect(second.recorded).toEqual([])

    const moved = await narrator.record(folderWith('One.', '{cue}Two.', 'Three.'), signal)
    expect(moved.recorded).toEqual([])

    const edited = await narrator.record(folderWith('One.', 'Two.', 'Four.'), signal)
    expect(edited).toEqual({ recorded: ['s1', 's2'], reused: ['s0'] })
  })
})
