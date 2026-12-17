import {
  type Action,
  Catalogue,
  type CutShot,
  captionArea,
  estimateSpeech,
  fitProfile,
  layOutLabels,
  ProductionCompiler,
  ProjectSchema,
  pictureArea,
  type Sight,
  SurveyReview,
  type Words,
} from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import {
  catalogue,
  compile,
  format,
  gate,
  gateFilm,
  movesFrom,
  only,
  profile,
  SPOKEN,
  slideOf,
  speech,
  stageOf,
  style,
  words,
} from './support/gate-film'
import { standard } from './support/standard'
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
    const cast = { left: { id: 'instrument.gate' }, right: { id: 'instrument.gate', options: { size: 'large' } } }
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

test('two packs may not publish the same name', () => {
  expect(() => new Catalogue([gate, gate])).toThrow(/two resources are called "instrument.gate"/)
})

test('unrecorded words are timed at the pace the profile asks for', () => {
  const { durationSeconds, characterStartSeconds } = estimateSpeech('A. B.', profile.speech)
  expect(characterStartSeconds[2]).toBeCloseTo(0.7)
  expect(durationSeconds).toBeCloseTo(1)
})

test('a name that every object answers to is still nobody', () => {
  const doing = (action: Action) => () => compile(gateFilm({ beats: [{ cue: 'start', actions: [action] }] }))
  expect(doing({ verb: 'attend', target: 'gate.constructor' })).toThrow('"gate.constructor" is not an anchor')
  expect(doing({ verb: 'run', target: 'gate.slide', to: 'constructor' })).toThrow('no position "constructor"')
})

test('a shot longer than the whole film may be is refused before anything is worked out', () => {
  expect(() => compile(gateFilm({ seconds: 1e9 }))).toThrow('lasts 1000000000.0 s by itself')
})

test('a project must make every choice itself', () => {
  const { error } = ProjectSchema.safeParse({ id: 'x', summary: 'Empty', keywords: [] })
  expect(error?.issues.map(({ message }) => message)).toEqual(
    ['profile', 'format', 'language', 'renderer', 'compositor', 'narrator', 'review', 'pack'].map(
      (choice) => `it does not choose a ${choice}`,
    ),
  )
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
    const { attention } = stageOf(only(compile(gateFilm({ beats }))))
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
    const scene = stageOf(only(compile(gateFilm({ beats: [at(late, moveCamera('gate.bolt', 'near'))] }))))
    const move = scene.camera.at(-1)
    expect(scene.durationInFrames).toBeGreaterThan((move?.frame ?? 0) + (move?.length ?? 0))
  })

  test('for its last label to be read', () => {
    const { durationInFrames, labels } = only(
      compile(gateFilm({ beats: [at(late, annotate('gate.bolt', 'tag', { side: 'below' }))] })),
    )
    expect(durationInFrames - (labels[0]?.startFrame ?? 0)).toBeGreaterThanOrEqual(30)
  })

  test('and no movement takes no time at all', () => {
    const shot = only(compile(gateFilm({ beats: [at('slides', run('gate.slide', { to: 'open', seconds: 0.001 }))] })))
    expect(slideOf(shot).filter((value) => value > 0 && value < 1)).toEqual([])
    expect(slideOf(shot).at(-1)).toBe(1)
  })
})

describe('looking through the camera', () => {
  const shot = only(compile(gateFilm()))
  type Box = [number, number, number, number]
  const look = (change: { bolt?: Box; hidden?: number } = {}): Sight => {
    const every = <T>(value: T) => Array.from({ length: shot.durationInFrames }, () => value)
    return {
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
  const checks = (survey: Sight, film = shot) =>
    new SurveyReview(style).examine(film, survey).problems.map(({ check }) => check)

  /** The same shot, with something else to say about its only layer. */
  const holding = (change: object) => ({
    ...shot,
    layers: shot.layers.map((layer) => ({ ...layer, content: { ...layer.content, ...change } })),
  })

  test('passes a clear shot', () => expect(checks(look({ bolt: [300, 700, 600, 1000] }))).toEqual([]))
  test.each([
    ['hidden', { hidden: 0.7 }, 'subject-hidden'],
    ['tiny', { bolt: [400, 990, 440, 1000] as Box }, 'subject-small'],
    ['outside the safe area', { bolt: [700, 700, 1200, 1000] as Box }, 'subject-outside'],
    ['labelled over itself', { bolt: [300, 500, 600, 700] as Box }, 'label-covers'],
    ['labelled over the captions', { bolt: [300, 100, 600, 290] as Box }, 'label-crowded'],
  ])('flags a subject that is %s', (_, change, check) => expect(checks(look(change))).toContain(check))

  test('judges a subject even when it is held for no time', () => {
    const brief = { frame: shot.durationInFrames - 1, length: 15, on: 'gate.bolt' }
    expect(checks(look({ hidden: 0.7 }), holding({ subjects: [brief] }))).toContain('subject-hidden')
  })

  test('judges a label against the view it is shown in', () => {
    const { views = [] } = shot.layers[0]?.content ?? {}
    const elsewhere = { frame: shot.durationInFrames - 1, length: 1, on: 'gate.bolt' }
    expect(checks(look({ bolt: [300, 500, 600, 700] }), holding({ views: [...views, elsewhere] }))).toContain(
      'label-covers',
    )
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
    const { startFrame = 0, endFrame = 0 } = box?.label ?? {}
    expect(box?.subject).toHaveLength(endFrame - startFrame)
  })
})

describe('what a renderer and a skin are given', () => {
  const film = only(compile(gateFilm()))
  const { captions, speech: said } = film
  const scene = stageOf(film)

  test('a value for every frame, with room either side for motion blur', () => {
    const tracks = [
      scene.elapsed,
      slideOf(film),
      ...[...scene.camera, ...scene.attention].map(({ progress }) => progress),
    ]
    for (const track of tracks) expect(track).toHaveLength(scene.durationInFrames + 3)
    expect(scene.firstKey).toBe(-1)
    expect([scene.elapsed[0], scene.elapsed.at(-1)]).toEqual([0, 1])
  })

  test('captions in seconds of the shot, with the moment each word is said', () => {
    const [phrase] = captions?.phrases ?? []
    expect(phrase?.words.map(({ text }) => text)).toEqual(['Now', 'the', 'bolt', 'slides', 'away.'])
    expect(phrase?.startSeconds).toBeCloseTo(0.2)
    expect(phrase?.words[2]?.startSeconds).toBeCloseTo(1)
    expect(captions?.area).toEqual(captionArea(style))
  })

  test('phrases that break where the narrator pauses, each with its end', () => {
    const text = 'When it is turned, the bolt slides.'
    const film = compileWith({ line: text }, speech(text))
    expect(film.captions?.phrases.map(({ words: spoken }) => spoken.at(-1)?.text)).toEqual(['turned,', 'slides.'])
    // 18 letters at 0.1 s, after a lead of 0.2 s.
    expect(film.captions?.phrases[0]?.endSeconds).toBeCloseTo(2)
  })

  test('the voice, and nothing of how it was timed', () => {
    expect(said).toEqual({ text: SPOKEN, audioFile: null, startFrame: 6 })
  })
})

function compileWith(spoken: Words, timing: ReturnType<typeof speech>): CutShot {
  const film = gateFilm({ beats: [] })
  return only(
    new ProductionCompiler(catalogue, style, standard).compile(film, { ...words, ...spoken }, { speech: timing }),
  )
}
