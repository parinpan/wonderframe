import type { NarrationTrack } from '@wonderframe/core'
import { describe, expect, it } from 'vitest'
import { type EpisodeDefinition, EpisodeTimeline } from '#episode'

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
