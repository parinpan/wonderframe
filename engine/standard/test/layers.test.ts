import {
  askedTwice,
  type Cut,
  type CutShot,
  defineLayer,
  defineVerb,
  type Edges,
  filesNeeded,
  fitProfile,
  type GivenFile,
  type LayerPlan,
  type OpenLayer,
  type Production,
  ProductionCompiler,
  type Sight,
  SurveyReview,
  shareShown,
  sightOf,
} from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { stagesIn } from '../src'
import { catalogue, format, gateFilm, only, profile, stageOf, words } from './support/gate-film'
import { standard } from './support/standard'

/* Pictures over and beside each other, and what the viewer can still see. */

const TITLES = { px: 80, weight: 600, lineHeight: 1.2, letterWidth: 0.5, widthPx: 760 }
const style = fitProfile({ ...profile, type: { ...profile.type, titles: TITLES } }, format)
/** Twice as wide as it is tall. */
const DRAWING = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"></svg>')
const files: Record<string, GivenFile> = { 'pictures/map.svg': { path: '/film/pictures/map.svg', bytes: DRAWING } }

type Shot = Production['shots'][number]
type Layer = Shot['layers'][number]

const map: Layer = { kind: 'picture', name: 'map', file: 'pictures/map.svg', fit: 'whole' }
const [stage] = gateFilm().shots[0]?.layers ?? []

function compile(change: Partial<Shot>, look = style): Cut {
  const shot: Shot = { id: 'one', seconds: 3, beats: [], layers: stage ? [stage] : [], ...change }
  const compiler = new ProductionCompiler(catalogue, look, standard)
  return compiler.compile({ id: 'film', shots: [shot] }, words, { speech: {}, files })
}
const shotWith = (change: Partial<Shot>) => only(compile(change))
const start = (...actions: Shot['beats'][number]['actions']) => [{ cue: 'start', actions: [...actions] }]

describe('a picture', () => {
  const contentOf = (change: Partial<Layer>) =>
    shotWith({ layers: [{ ...map, ...change } as Layer] }).layers[0]?.content

  test('keeps its shape, and is one file however long the shot is', () => {
    const whole = { file: 'pictures/map.svg', left: 0, top: 690, width: 1080, height: 540 }
    expect(contentOf({})?.source).toEqual({
      player: 'still',
      files: { 'pictures/map.svg': '/film/pictures/map.svg' },
      isKept: false,
      data: whole,
    })
    expect(contentOf({ fit: 'fill' })?.source?.data).toMatchObject({ left: -1380, top: 0, width: 3840, height: 1920 })
  })

  test('has parts of its own, which labels point at where they are in the film', () => {
    const area = { left: 0.5, top: 0.25, width: 0.5, height: 0.5 }
    const parts = { north: { left: 0, top: 0, width: 1, height: 0.5 } }
    const shot = shotWith({ layers: [{ ...map, area, parts }] })
    // Half the width is 540 pixels, so it is 270 tall, in the middle of 960.
    expect(sightOf(shot, {}).anchors['map.north']?.[0]).toEqual([540, 480 + 345, 1080, 480 + 345 + 135])
  })

  test('that nobody gave, or that does not say how large it is, is named', () => {
    const blank = { 'pictures/map.svg': { path: '', bytes: new TextEncoder().encode('<svg></svg>') } }
    const film = { id: 'film', shots: [{ id: 'one', seconds: 3, beats: [], layers: [map] }] }
    const compiler = new ProductionCompiler(catalogue, style, standard)
    expect(() => compiler.compile(film, words, { speech: {}, files: blank })).toThrow('does not say how large it is')
  })
})

describe('every layer', () => {
  test('may fade, and needs no code for it', () => {
    const fade = { verb: 'run', target: 'map.opacity', to: 'shown', seconds: 1, curve: 'cruise' }
    const shot = shotWith({ layers: [map], begin: { 'map.opacity': 'hidden' }, beats: start(fade) })
    const opacity = shot.layers[0]?.opacity ?? []
    expect(opacity).toHaveLength(shot.durationInFrames)
    expect([opacity[0], opacity[15], opacity.at(-1)]).toEqual([0, 0.5, 1])
  })

  test('is told apart by name, and its kind is found by its own', () => {
    expect(() => compile({ layers: [map, map] })).toThrow('two things are called "map"')
    expect(() => compile({ layers: [{ kind: 'yard/globe' }] })).toThrow('offers the kind of layer "yard/globe"')
    expect(() => compile({ layers: [{ ...map, flie: 'x' }] })).toThrow(/"map" was not told properly(.|\n)*flie/)
    const elsewhere = { verb: 'attend', target: 'map.whole' }
    expect(() => compile({ layers: [map], beats: start(elsewhere) })).toThrow('not on a layer of the kind "stage"')
  })

  test('may be one of several stages, each with its own camera and cast', () => {
    const right = { left: 0.5, top: 0, width: 0.5, height: 1 }
    const second = {
      ...stage,
      name: 'after',
      area: right,
      cast: { other: { id: 'instrument.gate' } },
      lightFor: 'other.whole',
    }
    const shot = shotWith({
      layers: [stage, { ...second, camera: { on: 'other.whole', framing: 'near' } }] as Layer[],
      beats: start({ verb: 'run', target: 'after.orbit', to: 'home', seconds: 1, curve: 'settle' }),
    })
    expect(stageOf(shot)).toMatchObject({ id: 'one.stage', size: { width: 1080, height: 1920 }, around: {} })
    const [, after] = shot.layers
    expect(after?.area).toEqual({ left: 540, top: 0, width: 540, height: 1920 })
    expect(after?.content.plan).toMatchObject({ id: 'one.after', name: 'after', size: { width: 540, height: 1920 } })
  })
})

test('a decoration may lie outside the safe area, but a stage needs room for its subject', () => {
  const corner = { left: 0, top: 0, width: 0.2, height: 0.1 }
  expect(() => compile({ layers: [{ ...map, area: corner }] })).not.toThrow()
  expect(() => compile({ layers: [{ ...stage, area: corner }] as Layer[] })).toThrow('outside the safe area')
})

describe('what a viewer can still see', () => {
  const inset = { left: 0.2, top: 0.2, width: 0.6, height: 0.4 }
  const over = (change: Partial<Layer>) => [stage, { ...map, fit: 'fill', area: inset, ...change }] as Layer[]
  /** The gate fills the middle of the picture on every frame, and nothing in its own layer hides it. */
  const checks = (change: Partial<Shot>): string[] => {
    const shot = shotWith({ ...change, seconds: 2 })
    const every = Array.from({ length: shot.durationInFrames }, (): [number, number, number, number] => [
      300, 450, 780, 1050,
    ])
    const sight: Sight = { anchors: { 'gate.whole': every }, hidden: { 'gate.whole': [[0, 0]] } }
    return new SurveyReview(style).examine(shot, sightOf(shot, { stage: sight })).problems.map(({ check }) => check)
  }

  test('a subject under a solid inset is noticed', () => {
    expect(checks({})).toEqual([])
    expect(checks({ layers: over({}) })).toContain('subject-hidden')
    expect(checks({ layers: over({ area: { left: 0, top: 0, width: 0.2, height: 0.2 } }) })).toEqual([])
  })

  test('so is one whose own layer has faded out', () => {
    const fade = { verb: 'run', target: 'stage.opacity', to: 'hidden', seconds: 0.5, curve: 'cruise' }
    expect(checks({ beats: start(fade) })).toContain('subject-hidden')
  })

  test('so is one that its own mask cuts away', () => {
    const small = { left: 0, top: 0, width: 0.5, height: 0.3 }
    expect(checks({ layers: [{ ...stage, area: small, mask: { shape: 'ellipse' } }] as Layer[] })).toContain(
      'subject-hidden',
    )
    expect(checks({ layers: [{ ...stage, mask: { picture: 'pictures/map.svg' } }] as Layer[] })).toEqual([
      'subject-masked',
    ])
  })

  describe('is worked out from', () => {
    const picture = { left: 0, top: 0, width: 1080, height: 1920 }
    const middle: Edges = [300, 450, 780, 1050]
    const share = (layers: Layer[], change: (plan: LayerPlan) => LayerPlan = (plan) => plan, box = middle, at = 0) => {
      const shot = shotWith({ layers })
      return shareShown({ ...shot, layers: shot.layers.map(change) }, at, box, 0, picture)
    }
    const only = (name: string, opacity: number) => (plan: LayerPlan) =>
      plan.name === name ? { ...plan, opacity: plan.opacity.map(() => opacity) } : plan

    test('how faint a layer above is, or how faint its own', () => {
      expect(share(over({}), only('map', 0.25))).toBe(0.75)
      expect(share([stage] as Layer[], only('stage', 0.25))).toBe(0.25)
    })

    test('layers above it, and never those below', () => {
      expect(share(over({}))).toBe(0)
      expect(share(over({}).toReversed(), undefined, middle, 1)).toBe(1)
    })

    test('what a picture above really covers', () => {
      // Wholly shown, it is 324 pixels tall in the middle of its 768. Filling, it would be wider than its own area.
      const tall = { left: 0.2, top: 0.2, width: 0.6, height: 0.4 }
      expect(share(over({ fit: 'whole', area: tall }), undefined, [300, 390, 780, 590])).toBe(1)
      expect(share(over({ fit: 'whole', area: tall }), undefined, [300, 620, 780, 900])).toBe(0)
      expect(share(over({ area: { left: 0, top: 0.2, width: 0.2, height: 0.4 } }))).toBe(1)
    })

    test('the shape of a mask, above it or its own', () => {
      const square = { left: 0, top: 0, width: 1, height: 0.5625 }
      const corner: Edges = [0, 0, 60, 60]
      const round = { shape: 'ellipse' } as const
      expect(share(over({ area: square }), undefined, corner)).toBe(0)
      expect(share(over({ area: square, mask: round }), undefined, corner)).toBe(1)
      expect(share([{ ...stage, mask: round }] as Layer[], undefined, corner)).toBe(0)
      const rounded = { shape: 'rounded', corner: 0.5 } as const
      expect(share([{ ...stage, mask: rounded }] as Layer[], undefined, corner)).toBe(0)
      expect(share([{ ...stage, mask: { ...rounded, corner: 0 } }] as Layer[], undefined, corner)).toBe(1)
    })
  })
})

describe('a subject is judged while the viewer has it', () => {
  const Seconds = 3
  const halves = [
    { left: 0, top: 0, width: 1, height: 0.5 },
    { left: 0, top: 0.5, width: 1, height: 0.5 },
  ]
  const { cast, ...scene } = stage as Layer & { cast: object }
  const first = { ...scene, cast, area: halves[0] }
  const second = {
    ...scene,
    name: 'after',
    cast: { other: { id: 'instrument.gate' } },
    lightFor: 'other.whole',
    area: halves[1],
  }
  const both = [first, { ...second, camera: { on: 'other.whole', framing: 'near' } }] as Layer[]
  const fade = (layer: string, to: string, seconds = 0.5) => ({
    verb: 'run',
    target: `${layer}.opacity`,
    to,
    seconds,
    curve: 'cruise',
  })
  const attend = { verb: 'attend', target: 'other.whole' }
  const hidden = (change: Partial<Shot>): string[] => {
    const shot = shotWith({ layers: both, seconds: Seconds, ...change })
    const boxes = (top: number) => Array.from({ length: 200 }, (): Edges => [300, top, 780, top + 400])
    const sight: Sight = { anchors: { 'gate.whole': boxes(300), 'other.whole': boxes(1300) }, hidden: {} }
    return new SurveyReview(style)
      .examine(shot, sight)
      .problems.flatMap(({ check, text }) => (check === 'subject-hidden' ? [text.split('"')[1] ?? ''] : []))
  }

  test('so a layer may fade in, and fade out at the end', () => {
    expect(hidden({})).toEqual([])
    expect(hidden({ begin: { 'stage.opacity': 'hidden' }, beats: start(fade('stage', 'shown')) })).toEqual([])
    const late = { cue: 'start', plusSeconds: 2.5, actions: [fade('stage', 'hidden')] }
    expect(hidden({ beats: [late] })).toEqual([])
  })

  test('and may give way to another that the viewer is sent to', () => {
    const begin = { 'after.opacity': 'hidden' }
    const change = [fade('stage', 'hidden'), fade('after', 'shown')]
    expect(hidden({ begin, beats: [{ cue: 'start', plusSeconds: 1, actions: [...change, attend] }] })).toEqual([])
    expect(hidden({ begin, beats: [{ cue: 'start', plusSeconds: 1, actions: change }] })).toEqual(['gate.whole'])
  })

  test('but a layer that goes early, never comes, or goes while it is looked at is noticed', () => {
    expect(hidden({ beats: start(fade('stage', 'hidden')) })).toEqual(['gate.whole'])
    expect(hidden({ begin: { 'stage.opacity': 'hidden' } })).toEqual(['gate.whole'])
    expect(hidden({ beats: start(attend, fade('after', 'hidden')) })).toContain('other.whole')
  })
})

describe('a label', () => {
  const coast = { left: 0, top: 0.4, width: 0.1, height: 0.2 }
  const label = { verb: 'annotate', target: 'map.coast', words: 'tag', side: 'below', seconds: 2 }
  const checks = (change: Partial<Layer>, others: Layer[] = []) => {
    const layers = [{ ...map, parts: { coast }, ...change }, ...others] as Layer[]
    const shot = shotWith({ layers, seconds: 2, beats: start(label) })
    return new SurveyReview(style).examine(shot, sightOf(shot, {})).problems.map(({ check }) => check)
  }

  test('points at something that can be seen', () => {
    expect(checks({})).not.toContain('label-missing')
    const cover = { ...map, name: 'cover', fit: 'fill' } as Layer
    expect(checks({}, [cover])).toContain('label-missing')
    // The layer it points at lies in front, so nothing hides it.
    const shot = shotWith({
      layers: [cover, { ...map, parts: { coast } } as Layer],
      seconds: 2,
      beats: start(label),
    })
    const found = new SurveyReview(style).examine(shot, sightOf(shot, {})).problems.map(({ check }) => check)
    expect(found).not.toContain('label-missing')
  })

  test('is noticed when that lies outside the picture, or is seen through one', () => {
    // Filling the picture, the drawing is 3840 pixels wide, so its coast is far off to the left.
    expect(checks({ fit: 'fill' })).toContain('label-missing')
    expect(checks({ mask: { picture: 'pictures/map.svg' } })).toContain('label-masked')
  })
})

describe('what a kind of layer gets wrong is said by name', () => {
  const compileWith = (open: Parameters<typeof defineLayer>[0]['open'], layers = [{ kind: 'yard/odd' }] as Layer[]) => {
    const odd = defineLayer({ data: z.strictObject({}), open })
    const loaded = { ...standard, layers: new Map([...standard.layers, ['yard/odd', odd]]) }
    const film = { id: 'film', shots: [{ id: 'one', seconds: 3, beats: [], layers }] }
    return () => new ProductionCompiler(catalogue, style, loaded).compile(film, words, { speech: {}, files })
  }
  const still: OpenLayer = {
    members: [],
    controls: [],
    parts: [],
    finish: () => ({ plan: null, source: { player: 'still', files: {}, isKept: true, data: null } }),
  }

  test('failing', () => {
    expect(
      compileWith(() => {
        throw new Error('no paint left')
      }),
    ).toThrow('the layer "odd" could not be opened: no paint left')
  })

  test('offering what belongs to another, or to the engine', () => {
    expect(compileWith(() => ({ ...still, parts: ['map.whole'] }), [map, { kind: 'yard/odd' }])).toThrow(
      '"odd" offers "map.whole"',
    )
    const driver = { summary: '', positions: { low: 0 }, start: 'low', mix: 'add', declare: '' } as const
    expect(compileWith(() => ({ ...still, controls: [{ target: 'odd.opacity', driver }] }))).toThrow(
      'offers "odd.opacity"',
    )
  })

  test('and asking for what every layer says is refused when it is loaded', () => {
    const taken = defineLayer({ data: z.strictObject({ note: z.string() }), open: () => still })
    expect(askedTwice(taken)).toEqual(['note'])
    expect(askedTwice(defineLayer({ data: z.strictObject({ colour: z.string() }), open: () => still }))).toEqual([])
  })
})

describe('what a layer is told as it ends', () => {
  const area = { left: 0.5, top: 0.25, width: 0.5, height: 0.5 }

  test('is in its own pixels, however large the film is', () => {
    const shot = shotWith({ layers: [{ ...stage, area }] as Layer[] })
    // The safe area is 120 to 888 across and, below the captions, about 456 to 1248 down. The layer begins at 540, 480.
    expect(stageOf(shot).pictureArea).toEqual({ left: 0, top: 0, width: 348, height: 768 })
  })

  test('an opacity stays between clear and solid, and starts on the first frame a viewer sees', () => {
    const rise = { verb: 'run', target: 'map.opacity', to: 'shown', seconds: 0.5, curve: 'cruise' }
    const shot = shotWith({ layers: [map], begin: { 'map.opacity': 'hidden' }, beats: start(rise) })
    const opacity = shot.layers[0]?.opacity ?? []
    expect(opacity[0]).toBe(0)
    expect(opacity.indexOf(1)).toBe(15)
    const double = defineVerb({
      data: z.strictObject({}),
      play: (_, score) => score.control('map.opacity').layer(() => 3),
    })
    const loaded = { ...standard, verbs: new Map([...standard.verbs, ['yard/double', double]]) }
    const film = {
      id: 'film',
      shots: [{ id: 'one', seconds: 1, layers: [map], beats: start({ verb: 'yard/double' }) }],
    }
    const cut = new ProductionCompiler(catalogue, style, loaded).compile(film, words, { speech: {}, files })
    expect(new Set(cut.shots[0]?.layers[0]?.opacity)).toEqual(new Set([1]))
  })

  test('a rounded corner is a share of its shorter side, and a mask may be a picture nobody else uses', () => {
    const wide = { left: 0, top: 0, width: 1, height: 0.25 }
    const shot = shotWith({ layers: [{ ...map, area: wide, mask: { shape: 'rounded', corner: 0.25 } }] })
    expect(shot.layers[0]?.mask).toEqual({ shape: 'rounded', cornerPx: 120 })
    const shots = [{ id: 'one', beats: [], layers: [{ ...map, mask: { picture: 'star.svg' } }] as Layer[] }]
    expect(filesNeeded(shots, standard)).toEqual(['pictures/map.svg', 'star.svg'])
  })

  test('a camera that travels counts as something happening', () => {
    const travel = { verb: 'camera', on: 'gate.bolt', framing: 'near', seconds: 1 }
    const still = shotWith({ layers: [stage] as Layer[] })
    const moving = shotWith({
      layers: [stage] as Layer[],
      beats: [{ cue: 'start', plusSeconds: 0.5, actions: [travel] }],
    })
    expect(still.activity).toEqual([])
    expect(moving.activity).toEqual([{ frame: 12, length: 30 }])
  })
})

describe('two stages side by side', () => {
  const upper = { left: 0, top: 0, width: 1, height: 0.5 }
  const before = { ...stage, area: upper } as Layer
  const after = {
    ...stage,
    name: 'after',
    area: { ...upper, top: 0.5 },
    cast: { other: { id: 'instrument.gate' } },
    lightFor: 'other.whole',
    camera: { on: 'other.whole', framing: 'near' },
  } as Layer
  const plans = (shot: CutShot) => stagesIn(shot).map(({ watch, pictureArea }) => ({ watch, pictureArea }))

  test('only the one that a label points at is watched there, and makes room for it', () => {
    const tag = { verb: 'annotate', target: 'gate.bolt', words: 'tag', side: 'above', seconds: 1 }
    const [plain, plainAfter] = plans(shotWith({ layers: [before, after] }))
    const [labelled, others] = plans(shotWith({ layers: [before, after], beats: start(tag) }))
    expect(others).toEqual(plainAfter)
    expect(labelled?.watch).toEqual([...(plain?.watch ?? []), 'gate.bolt'])
    expect(labelled?.pictureArea.height).toBeLessThan(plain?.pictureArea.height ?? 0)
  })

  test('each is asked only where its own parts are', () => {
    const follow = defineVerb({
      data: z.strictObject({ target: z.string(), control: z.string() }),
      play({ target, control }, score) {
        const place = score.place(target)
        score.control(control).layer((frame) => place(frame)[0])
      },
    })
    const loaded = { ...standard, verbs: new Map([...standard.verbs, ['yard/follow', follow]]) }
    const verb = 'yard/follow'
    const beats = start(
      { verb, target: 'gate.bolt', control: 'map.opacity' },
      { verb, target: 'other.bolt', control: 'map.opacity' },
    )
    const film = { id: 'film', shots: [{ id: 'one', seconds: 1, layers: [before, after, map], beats }] }
    const { wanted } = only(
      new ProductionCompiler(catalogue, style, loaded).compile(film, words, { speech: {}, files }),
    )
    expect(wanted.stage?.targets).toEqual(['gate.bolt'])
    expect(wanted.after?.targets).toEqual(['other.bolt'])
  })
})

describe('words on their own', () => {
  const write = (more: object = {}) => ({ verb: 'write', words: 'tag', at: 'middle', seconds: 2, ...more })
  const checks = (...actions: ReturnType<typeof write>[]) => {
    const shot = shotWith({ layers: [], seconds: 2, beats: start(...actions) })
    return new SurveyReview(style).examine(shot, sightOf(shot, {})).problems.map(({ check }) => check)
  }

  test('need no picture, and count as something happening', () => {
    const shot = shotWith({ layers: [], beats: start(write()) })
    expect(shot.layers).toEqual([])
    expect(shot.titles).toEqual([{ text: 'The bolt', place: 'middle', startFrame: 0, endFrame: 60 }])
    expect(checks(write())).toEqual([])
  })

  test('must stay long enough to read, and off each other', () => {
    expect(checks(write({ seconds: 0.5 }))).toContain('label-brief')
    expect(checks(write(), write())).toContain('label-crowded')
  })

  test('need a profile that says how they look', () => {
    const silent = fitProfile(profile, format)
    expect(() => compile({ layers: [], beats: start(write()) }, silent)).toThrow('says nothing about type.titles')
  })
})
