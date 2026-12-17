import {
  type Cut,
  fitProfile,
  type GivenFile,
  type Production,
  ProductionCompiler,
  type Profile,
  type Sight,
  SurveyReview,
  shareShown,
  sightOf,
} from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { catalogue, format, gateFilm, only, profile, stageOf, words } from './support/gate-film'
import { standard } from './support/standard'

/* Pictures over and beside each other, and what the viewer can still see. */

const TITLES: Profile['type']['titles'] = { px: 80, weight: 600, lineHeight: 1.2, letterWidth: 0.5, widthPx: 760 }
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
    const second = { ...stage, name: 'after', area: right, cast: { other: { id: 'instrument.gate' } } }
    const shot = shotWith({
      layers: [stage, { ...second, camera: { on: 'other.whole', framing: 'near' } }] as Layer[],
      beats: start({ verb: 'run', target: 'after.orbit', to: 'home', seconds: 1, curve: 'settle' }),
    })
    expect(stageOf(shot)).toMatchObject({ id: 'one-stage', size: { width: 1080, height: 1920 }, around: {} })
    const [, after] = shot.layers
    expect(after?.area).toEqual({ left: 540, top: 0, width: 540, height: 1920 })
    expect(after?.content.plan).toMatchObject({ id: 'one-after', name: 'after', size: { width: 540, height: 1920 } })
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

  test('a faint layer hides only as much as it shows', () => {
    const faint = { map: { plan: null } }
    const shot = shotWith({ layers: over({}) })
    const half = shot.layers.map((layer) =>
      layer.name in faint ? { ...layer, opacity: layer.opacity.map(() => 0.25) } : layer,
    )
    const picture = { left: 0, top: 0, width: 1080, height: 1920 }
    expect(shareShown({ ...shot, layers: half }, 0, [300, 450, 780, 1050], 0, picture)).toBe(0.75)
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
    expect(() => compile({ layers: [], beats: start(write()) }, silent)).toThrow('nothing about how a title looks')
  })
})
