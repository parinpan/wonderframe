import { captionArea, fitProfile, pictureArea } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import {
  compile,
  format,
  gateFilm,
  movesFrom,
  only,
  profile,
  SPOKEN,
  slideOf,
  speech,
  stageOf,
  style,
} from './support/gate-film'
import { annotate, at, attend, moveCamera, reveal, run } from './support/verbs'

describe('compiling a production', () => {
  test('a movement starts just before its word is spoken', () => {
    // "bolt" begins at letter 8: 0.8 s, plus the 0.2 s lead, less 0.1 s anticipation.
    expect(movesFrom(only(compile(gateFilm())))).toBe(27)
  })

  test('a slower voice moves everything with it', () => {
    const slow = only(compile(gateFilm(), speech(SPOKEN, 0.2)))
    expect(movesFrom(slow)).toBe(51)
    expect(slow.labels[0]?.startFrame).toBe(54)
  })

  test('a reveal works whichever control the resource says it does', () => {
    const shot = only(compile(gateFilm({ beats: [at('slides', reveal('gate.bolt', { as: 'cutaway' }))] })))
    expect(slideOf(shot).at(-1)).toBe(1)
  })

  test('the same resource can appear twice, with different options', () => {
    const cast = { left: { id: 'library/gate' }, right: { id: 'library/gate', options: { size: 'large' } } }
    const scene = stageOf(
      only(
        compile(
          gateFilm({
            cast,
            camera: { on: 'right.whole', framing: 'wide' },
            beats: [at('slides', run('right.slide', { to: 'open' }))],
          }),
        ),
      ),
    )
    expect(scene.cast.left?.options.size).toBe('small')
    expect(scene.cast.right?.options.size).toBe('large')
    expect(new Set(scene.controls.left?.slide)).toEqual(new Set([0]))
    expect(scene.controls.right?.slide?.at(-1)).toBe(1)
  })

  test('labels below a subject make room for themselves', () => {
    const bare = stageOf(only(compile(gateFilm({ beats: [at('slides', attend('gate.bolt'))] })))).pictureArea
    expect(stageOf(only(compile(gateFilm()))).pictureArea.height).toBeLessThan(bare.height)
  })

  test.each([
    ['an unknown cue', { beats: [at('missing', attend('gate.bolt'))] }, /no word is marked \{missing\}/],
    ['an unknown part', { beats: [at('slides', attend('gate.hinge'))] }, /"gate.hinge" is not a part/],
    ['an unknown position', { beats: [at('slides', run('gate.slide', { to: 'ajar' }))] }, /no position "ajar"/],
    ['an unknown framing', { beats: [at('slides', moveCamera('gate.bolt', 'macro'))] }, /no framing "macro"/],
    ['a missing resource', { set: { id: 'library/garden' } }, /there is no "library\/garden"/],
    ['a wrong option', { cast: { gate: { id: 'library/gate', options: { size: 'huge' } } } }, /no option size=huge/],
    [
      'words that do not exist',
      { beats: [at('slides', annotate('gate.bolt', 'lost', { side: 'left' }))] },
      /no words called "lost"/,
    ],
    [
      'overlapping moves',
      {
        beats: [
          at('slides', run('gate.slide', { to: 'open' })),
          at({ cue: 'slides', plusSeconds: 0.2 }, run('gate.slide', { to: 'shut' })),
        ],
      },
      /before it has finished/,
    ],
  ])('refuses %s', (_, change, message) => {
    expect(() => compile(gateFilm(change))).toThrow(message)
  })

  test('refuses a sentence typed into a shot', () => {
    expect(() => compile(gateFilm({ say: 'Now the bolt slides away.' }))).toThrow(/lower-case-with-dashes/)
  })

  test('refuses a film over its length limit', () => {
    expect(() => compile({ ...gateFilm(), maximumSeconds: 1 })).toThrow(/the limit is 1 s/)
  })

  test('refuses timing recorded for different words', () => {
    expect(() => compile(gateFilm(), speech('Now the bolt slides.'))).toThrow(/changed after they were timed/)
  })
})

describe('a shot without a voice', () => {
  const silent = { say: undefined, seconds: 4, beats: [at('start', attend('gate.bolt'))] }

  test('lasts as long as it is told to', () => {
    const { durationInFrames, speech: spoken } = only(compile(gateFilm(silent)))
    expect(spoken).toBeNull()
    expect(durationInFrames).toBe(120)
  })

  test('has no words to hang a cue on', () => {
    expect(() => compile(gateFilm({ ...silent, beats: [at('slides', attend('gate.bolt'))] }))).toThrow(/says nothing/)
  })
})

describe('a profile fitted to a format', () => {
  test('keeps its proportions at any size', () => {
    const small = fitProfile(profile, { ...format, width: 540, height: 960 })
    expect(small.type.captions.px).toBe(30)
    expect(small.standards.smallestSubjectPx).toBe(45)
  })

  test('puts captions where the profile wants them, and the subject in what is left', () => {
    const { type } = profile
    const below = fitProfile({ ...profile, type: { ...type, captions: { ...type.captions, place: 'bottom' } } }, format)
    expect(captionArea(style).top).toBe(288)
    expect(captionArea(below).top).toBe(288 + 960 - 132)
    expect(pictureArea(below).top).toBe(288)
    expect(pictureArea(below).height).toBe(pictureArea(style).height)
  })
})
