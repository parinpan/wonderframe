import { describe, expect, test } from 'vitest'
import {
  annotate,
  at,
  attend,
  Catalogue,
  type Cut,
  captionArea,
  estimateSpeech,
  type Format,
  fitProfile,
  layOutLabels,
  missingChoices,
  moveCamera,
  type Production,
  ProductionCompiler,
  type Profile,
  pictureArea,
  production,
  type Resource,
  reveal,
  run,
  type Survey,
  SurveyReview,
  type Words,
} from '../src'

const gate: Resource = {
  id: 'instrument.gate',
  kind: 'instrument',
  mood: '',
  version: '1.0.0',
  status: 'provisional',
  summary: 'A gate',
  tags: ['test'],
  module: 'library.instrument.gate',
  anchors: { whole: 'All of it', bolt: 'The bolt' },
  drivers: {
    slide: {
      summary: 'Slides',
      positions: { shut: 0, open: 1 },
      start: 'shut',
      seconds: 1,
      ease: 'settle',
      declare: '',
    },
  },
  options: { size: ['small', 'large'] },
  reveals: { bolt: { cutaway: ['slide', 'open'] } },
  slots: {},
  data: [],
  sources: [],
}
const room: Resource = {
  ...gate,
  id: 'set.room',
  kind: 'set',
  anchors: { floor: 'The floor' },
  drivers: {},
  options: {},
  reveals: {},
}
const catalogue = new Catalogue([gate, room])

const format: Format = {
  id: 'tall',
  width: 1080,
  height: 1920,
  fps: 30,
  safeArea: { left: 120, top: 288, width: 768, height: 960 },
}

const profile: Profile = {
  id: 'test',
  version: '1.0.0',
  status: 'provisional',
  looks: {},
  framings: ['wide', 'near'],
  pacing: {
    leadSeconds: 0.2,
    tailSeconds: 0.5,
    anticipationSeconds: 0.1,
    labelSeconds: 1,
    cameraSeconds: 1,
    attentionSeconds: 0.5,
    readingSeconds: 1,
    maximumSeconds: 20,
  },
  speech: { secondsPerCharacter: 0.1, pauseSeconds: { '.': 0.5 }, volume: 1 },
  type: {
    family: 'Any',
    captions: {
      px: 60,
      weight: 700,
      lineHeight: 1.1,
      lines: 2,
      place: 'top',
      clearance: 0.6,
      longestPhrase: 48,
      shortestPhrase: 14,
    },
    labels: { px: 48, weight: 600, lineHeight: 1.15, letterWidth: 0.5, gapPx: 34, widthPx: 400 },
  },
  colour: { ink: '#000000', paper: '#ffffff', stress: '#ff0000' },
  standards: {
    longestStillSeconds: 2,
    mostHidden: 0.4,
    mostOutside: 0.15,
    smallestSubjectPx: 90,
    smallestGapPx: 14,
    mostCovering: 0.1,
  },
}
const style = fitProfile(profile, format)

const words: Words = { line: 'Now the {slides}bolt slides away.', tag: 'The bolt' }
const SPOKEN = 'Now the bolt slides away.'

function speech(text = SPOKEN, secondsPerLetter = 0.1) {
  const starts = Array.from(text, (_, index) => index * secondsPerLetter)
  return {
    line: {
      text,
      requestHash: 'x',
      audioFile: null,
      durationSeconds: text.length * secondsPerLetter,
      characterStartSeconds: starts,
      characterEndSeconds: starts.map((start) => start + secondsPerLetter),
    },
  }
}

function gateFilm(change: Partial<Production['shots'][number]> = {}): Production {
  return production('film', {
    shots: [
      {
        id: 'one',
        set: { id: 'set.room' },
        cast: { gate: { id: 'instrument.gate' } },
        say: 'line',
        camera: { on: 'gate.whole', framing: 'wide' },
        beats: [
          at(
            'slides',
            run('gate.slide', { to: 'open' }),
            attend('gate.bolt'),
            annotate('gate.bolt', 'tag', { side: 'below' }),
          ),
        ],
        ...change,
      },
    ],
  })
}

const compile = (film: Production, spoken = speech()): Cut =>
  new ProductionCompiler(catalogue, style).compile(film, words, spoken)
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
    const { scene } = only(
      compile(
        gateFilm({
          cast,
          camera: { on: 'right.whole', framing: 'wide' },
          beats: [at('slides', run('right.slide', { to: 'open' }))],
        }),
      ),
    )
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
    ['a missing resource', { set: { id: 'set.garden' } }, /there is no "set.garden"/],
    ['a wrong option', { cast: { gate: { id: 'instrument.gate', options: { size: 'huge' } } } }, /no option size=huge/],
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
    const { scene, speech: spoken } = only(compile(gateFilm(silent)))
    expect(spoken).toBeNull()
    expect(scene.durationInFrames).toBe(120)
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

test('two packs may not publish the same name', () => {
  expect(() => new Catalogue([gate, gate])).toThrow(/two resources are called "instrument.gate"/)
})

test('unrecorded words are timed at the pace the profile asks for', () => {
  const { durationSeconds, characterStartSeconds } = estimateSpeech('A. B.', profile.speech)
  expect(characterStartSeconds[2]).toBeCloseTo(0.7)
  expect(durationSeconds).toBeCloseTo(1)
})

test('a project must make every choice itself', () => {
  expect(missingChoices({ id: 'x', language: 'en', narrator: null, assets: [], reviews: [] })).toEqual([
    'it does not choose a profile',
    'it does not choose a format',
    'it does not choose a renderer',
    'it does not choose a compositor',
  ])
})

describe('moments that collide', () => {
  const soon = { cue: 'slides', plusSeconds: 0.3 }

  test.each([
    [
      'camera moves',
      moveCamera('gate.bolt', 'near'),
      moveCamera('gate.whole', 'wide'),
      /the camera is told to move again/,
    ],
    ['attention', attend('gate.bolt'), attend('gate.whole'), /attention is told to move again/],
  ])('refuses overlapping %s', (_, first, second, message) => {
    expect(() => compile(gateFilm({ beats: [at('slides', first), at(soon, second)] }))).toThrow(message)
  })

  test('refuses a beat declared after one that follows it', () => {
    const beats = [at({ cue: 'slides', plusSeconds: 1 }, attend('gate.bolt')), at('slides', attend('gate.whole'))]
    expect(() => compile(gateFilm({ beats }))).toThrow(/before it has finished/)
  })

  test('the eye may go somewhere other than the camera in the same beat', () => {
    const beats = [at('slides', moveCamera('gate.whole', 'near'), attend('gate.bolt'))]
    const { attention } = only(compile(gateFilm({ beats }))).scene
    expect(attention.map(({ on }) => on)).toEqual(['gate.whole', 'gate.bolt'])
  })

  test('refuses two shots with one name', () => {
    const film = gateFilm()
    expect(() => compile({ ...film, shots: [...film.shots, ...film.shots] })).toThrow(/two shots are called "one"/)
  })
})

describe('a shot lasts long enough', () => {
  const late = { cue: 'slides', plusSeconds: 3 }

  test('for the camera to arrive', () => {
    const { scene } = only(compile(gateFilm({ beats: [at(late, moveCamera('gate.bolt', 'near'))] })))
    const move = scene.camera.at(-1)
    expect(scene.durationInFrames).toBeGreaterThan((move?.frame ?? 0) + (move?.length ?? 0))
  })

  test('for its last label to be read', () => {
    const { scene, labels } = only(
      compile(gateFilm({ beats: [at(late, annotate('gate.bolt', 'tag', { side: 'below' }))] })),
    )
    expect(scene.durationInFrames - (labels[0]?.startFrame ?? 0)).toBeGreaterThanOrEqual(30)
  })

  test('and no movement takes no time at all', () => {
    const { scene } = only(
      compile(gateFilm({ beats: [at('slides', run('gate.slide', { to: 'open', seconds: 0.001 }))] })),
    )
    expect(scene.drivers.gate?.slide?.moves[0]?.length).toBe(1)
  })
})

describe('looking through the camera', () => {
  const shot = only(compile(gateFilm()))
  type Box = [number, number, number, number]
  const look = (change: { bolt?: Box; hidden?: number } = {}): Survey => {
    const every = <T>(value: T) => Array.from({ length: shot.scene.durationInFrames }, () => value)
    return {
      shot: 'one',
      seconds: 1,
      anchors: {
        'gate.whole': every<Box>([200, 480, 800, 1000]),
        'gate.bolt': every(change.bolt ?? ([300, 600, 600, 900] as Box)),
      },
      hidden: {
        'gate.whole': [[0, 0]],
        'gate.bolt': [
          [0, 0],
          [60, change.hidden ?? 0],
        ],
      },
    }
  }
  const checks = (survey: Survey, film = shot) =>
    new SurveyReview(style).examine(film, survey).problems.map(({ check }) => check)

  test('passes a clear shot', () => expect(checks(look({ bolt: [300, 700, 600, 1000] }))).toEqual([]))
  test.each([
    ['hidden', { hidden: 0.7 }, 'subject-hidden'],
    ['tiny', { bolt: [400, 990, 440, 1000] as Box }, 'subject-small'],
    ['outside the safe area', { bolt: [700, 700, 1200, 1000] as Box }, 'subject-outside'],
    ['labelled over itself', { bolt: [300, 500, 600, 700] as Box }, 'label-covers'],
    ['labelled over the captions', { bolt: [300, 100, 600, 290] as Box }, 'label-crowded'],
  ])('flags a subject that is %s', (_, change, check) => expect(checks(look(change))).toContain(check))

  test('judges a subject even when it is held for no time', () => {
    const { scene } = shot
    const brief = { frame: scene.durationInFrames - 1, length: 15, on: 'gate.bolt' }
    const film = { ...shot, scene: { ...scene, attention: [brief] } }
    expect(checks(look({ hidden: 0.7 }), film)).toContain('subject-hidden')
  })

  test('judges a label against the view it is shown in', () => {
    const elsewhere = { frame: shot.scene.durationInFrames - 1, length: 1, on: 'gate.bolt', framing: 'near' }
    const film = { ...shot, scene: { ...shot.scene, camera: [...shot.scene.camera, elsewhere] } }
    expect(checks(look({ bolt: [300, 500, 600, 700] }), film)).toContain('label-covers')
  })

  test('flags a label whose subject is behind the camera', () => {
    const survey = look()
    const unseen = {
      ...survey,
      anchors: { ...survey.anchors, 'gate.bolt': survey.anchors['gate.bolt']?.map(() => null) ?? [] },
    }
    expect(checks(unseen)).toContain('label-missing')
  })

  test('flags a shot where nothing happens', () => {
    expect(checks(look(), { ...shot, activity: [] })).toContain('stillness')
  })

  test('an allowed finding becomes a note that keeps its reason', () => {
    const allowed = { ...shot, allow: [{ check: 'subject-hidden', because: 'It is meant to be a surprise.' }] }
    const result = new SurveyReview(style).examine(allowed, look({ hidden: 0.7, bolt: [300, 700, 600, 1000] }))
    expect(result.problems).toEqual([])
    expect(result.notes[0]).toContain('meant to be a surprise')
  })

  test('a label is drawn exactly where it was checked', () => {
    const [box] = layOutLabels(shot, look(), style)
    expect(box?.top).toBe(934)
    expect(box?.lines).toEqual(['The bolt'])
  })
})
