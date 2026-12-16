import type { NarrationTrack } from '@wonderframe/core'
import { describe, expect, it } from 'vitest'
import { FilmCut, type FilmShot } from '../src/film-cut'

const text = 'one two two three'
/** Ten characters a second. */
const track: NarrationTrack = {
  provider: 'estimate',
  scenes: {
    count: {
      text,
      requestHash: 'test',
      audioFile: null,
      durationSeconds: text.length / 10,
      characterStartSeconds: [...text].map((_, index) => index / 10),
      characterEndSeconds: [...text].map((_, index) => (index + 1) / 10),
    },
  },
}

function cutOf(...shots: FilmShot[]): FilmCut {
  return new FilmCut({ id: 'test', episodeId: 'test', shots }, track)
}

const opening: FilmShot = {
  id: 'a',
  blender: 'x.a',
  durationInFrames: 20,
  voice: { sceneId: 'count', startFrame: 5 },
  cues: { go: 'one' },
}

describe('FilmCut', () => {
  it('places cues relative to their own shot, even when the voice began earlier', () => {
    const cut = cutOf(opening, { id: 'b', blender: 'x.b', durationInFrames: 60, cues: { hit: 'three' } })
    // "three" starts at character 12: 1.2 s is frame 36, after a 5-frame lead, in a shot starting at 20.
    expect(cut.shots.map(({ cues }) => cues)).toEqual([{ go: 5 }, { hit: 21 }])
    expect(cut.durationInFrames).toBe(80)
  })

  it.each([
    ['a word never spoken', 'four', /exactly once; found 0/],
    ['an ambiguous word', 'two', /exactly once; found 2/],
    ['a word heard after the shot ends', 'three', /falls outside/],
  ])('rejects a cue on %s', (_, word, message) => {
    expect(() => cutOf({ ...opening, cues: { go: word } })).toThrow(message)
  })

  it('refuses to cut the narrator off', () => {
    expect(() => cutOf(opening)).toThrow(/before its narration/)
  })
})
