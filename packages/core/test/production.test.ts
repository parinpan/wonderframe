import { describe, expect, test } from 'vitest'
import {
  annotate, at, attend, Catalogue, layOutLabels, moveCamera, production, ProductionCompiler, reveal, run, SurveyReview,
  type Cut, type Production, type Profile, type Resource, type Survey, type Words,
} from '../src/production'

const gate: Resource = {
  id: 'instrument.gate', kind: 'instrument', version: '1.0.0', status: 'provisional', summary: 'A gate', tags: ['test'], module: 'library.instrument.gate',
  anchors: { whole: 'All of it', bolt: 'The bolt' },
  drivers: { slide: { summary: 'Slides', positions: { shut: 0, open: 1 }, start: 'shut', seconds: 1, ease: 'settle', declare: '' } },
  options: { size: ['small', 'large'] }, reveals: { bolt: { cutaway: ['slide', 'open'] } }, slots: {}, data: [], sources: [],
}
const room: Resource = { ...gate, id: 'set.room', kind: 'set', anchors: { floor: 'The floor' }, drivers: {}, options: {}, reveals: {} }
const catalogue = new Catalogue({ roles: [], resources: [gate, room] })

const profile: Profile = {
  id: 'plain', version: '1.0.0', status: 'provisional', blenderPackage: 'plain', framings: ['wide', 'near'],
  frame: { width: 1080, height: 1920, fps: 30, safeArea: { left: 120, top: 288, width: 768, height: 960 } },
  pacing: { leadSeconds: 0.2, tailSeconds: 0.5, anticipationSeconds: 0.1, labelSeconds: 1, cameraSeconds: 1, attentionSeconds: 0.5, longestStillSeconds: 2 },
  length: { targetSeconds: 10, maximumSeconds: 20 },
  type: { family: 'Any', captionPx: 60, captionWeight: 700, captionLineHeight: 1.1, captionLines: 2, labelPx: 48, labelWeight: 600 },
  colour: { ink: '#000000', paper: '#ffffff', stress: '#ff0000' }, finish: { grain: 0, vignette: 0 }, narrationVolume: 1,
}

const words: Words = { line: 'Now the {slides}bolt slides away.', tag: 'The bolt' }
const SPOKEN = 'Now the bolt slides away.'

function speech(text = SPOKEN, secondsPerLetter = 0.1) {
  const starts = Array.from(text, (_, index) => index * secondsPerLetter)
  return { line: { text, requestHash: 'x', audioFile: null, durationSeconds: text.length * secondsPerLetter, characterStartSeconds: starts, characterEndSeconds: starts.map((start) => start + secondsPerLetter) } }
}

function gateFilm(change: Partial<Production['shots'][number]> = {}): Production {
  return production('film', {
    shots: [{
      id: 'one', set: { id: 'set.room' }, cast: { gate: { id: 'instrument.gate' } }, say: 'line', camera: { on: 'gate.whole', framing: 'wide' },
      beats: [at('slides', run('gate.slide', { to: 'open' }), attend('gate.bolt'), annotate('gate.bolt', 'tag', { side: 'below' }))], ...change,
    }],
  })
}

const compile = (film: Production, spoken = speech()): Cut => new ProductionCompiler(catalogue, profile).compile(film, words, spoken)
const only = (cut: Cut) => {
  const [shot] = cut.shots
  if (!shot) throw new Error('no shot')
  return shot
}

describe('compiling a production', () => {
  test('a movement starts just before its word is spoken', () => {
    const track = only(compile(gateFilm())).scene.drivers.gate?.slide
    // "bolt" begins at letter 8: 0.8 s, plus the 0.2 s lead, less 0.1 s anticipation.
    expect(track?.moves[0]).toMatchObject({ frame: 27, length: 30, from: 0, to: 1, ease: 'settle' })
  })

  test('a slower voice moves everything with it', () => {
    const slow = only(compile(gateFilm(), speech(SPOKEN, 0.2)))
    expect(slow.scene.drivers.gate?.slide?.moves[0]?.frame).toBe(51)
    expect(slow.labels[0]?.startFrame).toBe(54)
  })

  test('a reveal works whichever control the resource says it does', () => {
    const shot = only(compile(gateFilm({ beats: [at('slides', reveal('gate.bolt', { as: 'cutaway' }))] })))
    expect(shot.scene.drivers.gate?.slide?.moves).toHaveLength(1)
  })

  test('the same resource can appear twice, with different options', () => {
    const cast = { left: { id: 'instrument.gate' }, right: { id: 'instrument.gate', options: { size: 'large' } } }
    const { scene } = only(compile(gateFilm({ cast, camera: { on: 'right.whole', framing: 'wide' }, beats: [at('slides', run('right.slide', { to: 'open' }))] })))
    expect(scene.cast.left?.options.size).toBe('small')
    expect(scene.cast.right?.options.size).toBe('large')
    expect(scene.drivers.left?.slide?.moves).toHaveLength(0)
  })

  test('labels below a subject make room for themselves', () => {
    const bare = only(compile(gateFilm({ beats: [at('slides', attend('gate.bolt'))] }))).scene.pictureArea
    expect(only(compile(gateFilm())).scene.pictureArea.height).toBeLessThan(bare.height)
  })

  test.each([
    ['an unknown cue', { beats: [at('missing', attend('gate.bolt'))] }, /no word is marked \{missing\}/],
    ['an unknown anchor', { beats: [at('slides', attend('gate.hinge'))] }, /"gate.hinge" is not an anchor/],
    ['an unknown position', { beats: [at('slides', run('gate.slide', { to: 'ajar' }))] }, /no position "ajar"/],
    ['an unknown framing', { beats: [at('slides', moveCamera('gate.bolt', 'macro'))] }, /no framing "macro"/],
    ['a missing resource', { set: { id: 'set.moon' } }, /there is no "set.moon"/],
    ['a wrong option', { cast: { gate: { id: 'instrument.gate', options: { size: 'huge' } } } }, /no option size=huge/],
    ['words that do not exist', { beats: [at('slides', annotate('gate.bolt', 'lost', { side: 'left' }))] }, /no words called "lost"/],
    ['overlapping moves', { beats: [at('slides', run('gate.slide', { to: 'open' })), at({ cue: 'slides', plusSeconds: 0.2 }, run('gate.slide', { to: 'shut' }))] }, /before it has finished/],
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

describe('looking through the camera', () => {
  const shot = only(compile(gateFilm()))
  type Box = [number, number, number, number]
  const look = (change: { bolt?: Box; hidden?: number } = {}): Survey => {
    const every = <T,>(value: T) => Array.from({ length: shot.scene.durationInFrames }, () => value)
    return {
      shot: 'one', seconds: 1,
      anchors: { 'gate.whole': every<Box>([200, 480, 800, 1000]), 'gate.bolt': every(change.bolt ?? ([300, 600, 600, 900] as Box)) },
      hidden: { 'gate.whole': [[0, 0]], 'gate.bolt': [[0, 0], [60, change.hidden ?? 0]] },
    }
  }
  const checks = (survey: Survey, film = shot) => new SurveyReview(profile).examine(film, survey).problems.map(({ check }) => check)

  test('passes a clear shot', () => expect(checks(look({ bolt: [300, 700, 600, 1000] }))).toEqual([]))
  test.each([
    ['hidden', { hidden: 0.7 }, 'subject-hidden'],
    ['tiny', { bolt: [400, 990, 440, 1000] as Box }, 'subject-small'],
    ['outside the safe area', { bolt: [700, 700, 1200, 1000] as Box }, 'subject-outside'],
    ['labelled over itself', { bolt: [300, 500, 600, 700] as Box }, 'label-covers'],
    ['labelled over the captions', { bolt: [300, 100, 600, 290] as Box }, 'label-crowded'],
  ])('flags a subject that is %s', (_, change, check) => expect(checks(look(change))).toContain(check))

  test('flags a shot where nothing happens', () => {
    expect(checks(look(), { ...shot, activity: [] })).toContain('stillness')
  })

  test('an allowed finding becomes a note that keeps its reason', () => {
    const allowed = { ...shot, allow: [{ check: 'subject-hidden', because: 'It is meant to be a surprise.' }] }
    const result = new SurveyReview(profile).examine(allowed, look({ hidden: 0.7, bolt: [300, 700, 600, 1000] }))
    expect(result.problems).toEqual([])
    expect(result.notes[0]).toContain('meant to be a surprise')
  })

  test('a label is drawn exactly where it was checked', () => {
    const [box] = layOutLabels(shot, look(), profile)
    expect(box?.top).toBe(934)
    expect(box?.lines).toEqual(['The bolt'])
  })
})
