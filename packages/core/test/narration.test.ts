import { describe, expect, it } from 'vitest'
import { type EpisodeDefinition, EpisodeTimeline, NarrationScript, type NarrationTrack, SceneSpeech } from '../src'

const SECONDS_PER_CHARACTER = 0.1

function evenSpeech(text: string) {
  const starts = Array.from({ length: text.length }, (_, index) => index * SECONDS_PER_CHARACTER)
  return {
    text,
    requestHash: 'test',
    audioFile: null,
    durationSeconds: text.length * SECONDS_PER_CHARACTER,
    characterStartSeconds: starts,
    characterEndSeconds: starts.map((start) => start + SECONDS_PER_CHARACTER),
  }
}

describe('NarrationScript', () => {
  it('strips markers and points each cue at the word after it', () => {
    const script = new NarrationScript('The {spin}Moon {far-side}hides.')
    expect(script.spokenText).toBe('The Moon hides.')
    expect(script.cues).toEqual([
      { name: 'spin', characterIndex: 4 },
      { name: 'far-side', characterIndex: 9 },
    ])
  })

  it.each([
    ['a repeated cue', 'A {x}b {x}c'],
    ['an unclosed marker', 'A {x b'],
    ['an invalid name', 'A {Bad Name}b'],
    ['a cue with nothing after it', 'A b{x}'],
  ])('rejects %s', (_, text) => {
    expect(() => new NarrationScript(text)).toThrow()
  })
})

describe('EpisodeTimeline', () => {
  const scene = (id: string, narration: string, holdWeight = 1) => ({
    id,
    template: 'test',
    props: {},
    narration,
    leadInSeconds: 0.5,
    tailSeconds: 0.5,
    holdWeight,
    opening: 'cut' as const,
  })
  const episode = (durationSeconds: number): EpisodeDefinition => ({
    id: 'test',
    title: 'Test',
    durationSeconds,
    scenes: [scene('one', '0123456789'), scene('two', '01234{mark}56789', 3)],
  })
  const track: NarrationTrack = {
    provider: 'estimate',
    scenes: { one: evenSpeech('0123456789'), two: evenSpeech('0123456789') },
  }

  it('shares spare time by weight and fills the episode exactly', () => {
    const { scenes, durationInFrames, spareSeconds } = new EpisodeTimeline(episode(8), track)
    expect(spareSeconds).toBeCloseTo(4)
    expect(scenes.map((timing) => [timing.startFrame, timing.durationInFrames])).toEqual([
      [0, 90],
      [90, 150],
    ])
    expect(durationInFrames).toBe(240)
  })

  it('places cues by when their word is spoken', () => {
    expect(new EpisodeTimeline(episode(8), track).scenes[1]?.cueFrames).toEqual({ mark: 30 })
  })

  it('refuses to cut narration short', () => {
    expect(() => new EpisodeTimeline(episode(3), track)).toThrow(/overruns the 3s episode by 1.00s/)
  })

  it('refuses a recording of an older script', () => {
    const stale = { ...track, scenes: { ...track.scenes, one: evenSpeech('something old') } }
    expect(() => new EpisodeTimeline(episode(8), stale)).toThrow(/out of date/)
  })
})

describe('SceneSpeech', () => {
  it('does not count the silence recorded after the last word', () => {
    const recorded = { ...evenSpeech('Hi.'), durationSeconds: 1.4, characterEndSeconds: [0.1, 0.2, 1.4] }
    expect(new SceneSpeech(recorded).durationSeconds).toBeCloseTo(0.35)
  })
})

describe('SceneSpeech captions', () => {
  const captions = (text: string) => new SceneSpeech(evenSpeech(text)).captionPhrases().map((phrase) => phrase.text)

  it.each([
    [
      'breaks at a pause',
      "But if it didn't, we'd see every side of it.",
      ["But if it didn't,", "we'd see every side of it."],
    ],
    ['runs a short opener on', 'Instead, it turns once.', ['Instead, it turns once.']],
    [
      'splits a long phrase evenly, with no word left alone',
      "Earth's gravity slowed its spin until the two matched.",
      ["Earth's gravity slowed its", 'spin until the two matched.'],
    ],
  ])('%s', (_, text, expected) => {
    expect(captions(text)).toEqual(expected)
  })
})
