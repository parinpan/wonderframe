import { Catalogue, ProductionCompiler, type Resource, type ResourceDefinition } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import {
  catalogue,
  gate,
  gateFilm,
  only,
  room,
  type ShotChange,
  speech,
  stageOf,
  style,
  words,
} from './support/gate-film'
import { standard } from './support/standard'

/* Who is on a stage: chosen by name or by meaning, dressed, standing on each other, and never by accident. */

const resource = (id: string, definition: ResourceDefinition): Resource => ({ id, folder: `/${id}`, definition })
const bare = { licence: 'invented', surfaces: {}, forms: { any: './x' } }
const yard = resource('moor/yard', {
  ...bare,
  summary: 'A yard',
  parts: { ground: 'The ground' },
  marks: { corner: 'A corner' },
  controls: { fog: { summary: 'Fog', positions: { clear: 0, thick: 1 }, mix: 'exclusive' } },
  options: { wall: { values: ['low', 'high'] } },
  fits: ['places/outside'],
  contains: { lamp: { id: 'moor/lamp', on: 'corner', at: [0, 0, 2] } },
})
const lamp = resource('moor/lamp', {
  ...bare,
  summary: 'A lamp',
  parts: { flame: 'The flame' },
  marks: { hook: 'Under it' },
  surfaces: { iron: 'The frame' },
})
const rusty = resource('moor/rusty-gate', {
  summary: 'Ours',
  licence: 'invented',
  from: 'library/gate',
  options: { size: 'large' },
})
const known = new Catalogue([...catalogue.all, yard, lamp, rusty])
const bound = { ...style, bindings: { 'places/outside': 'moor/yard', 'places/inside': 'library/room' } }

const attempt = (change: ShotChange) =>
  new ProductionCompiler(known, bound, standard).attempt(gateFilm(change), words, { speech: speech() })
const stage = (change: ShotChange) => {
  const { cut, problems } = attempt(change)
  expect(problems).toEqual([])
  return stageOf(only(cut))
}
const problemsOf = (change: ShotChange) => attempt(change).problems.join('\n')

const outside = { fits: 'places/outside', options: { 'moor/yard': { wall: 'low' } } }
const foggy = { 'stage.fog': 'thick' }

describe('a place chosen by what it means', () => {
  test('is whatever the look answers with, in the options said for that answer', () => {
    const { cast, controls } = stage({ set: outside, begin: foggy })
    expect(cast.stage).toMatchObject({ id: 'moor/yard', options: { wall: 'low' }, stand: null })
    expect(new Set(controls.stage?.fog)).toEqual(new Set([1]))
    const [layer] = only(attempt({ set: outside, begin: foggy }).cut).layers
    expect(layer?.content.uses?.[0]).toMatchObject({ id: 'moor/yard', fits: 'places/outside' })
  })

  test('is drawn just as if it had been called by its name', () => {
    const named = { id: 'moor/yard', options: { wall: 'low' } }
    expect(stage({ set: outside, begin: foggy })).toEqual(stage({ set: named, begin: foggy }))
  })

  test.each([
    ['nothing answers', { set: { fits: 'places/underground' } }, 'nothing that fits "places/underground"'],
    ['the answer never claims to mean that', { set: { fits: 'places/inside' } }, 'does not say that it fits'],
    ['it is also chosen by name', { set: { id: 'library/room', fits: 'places/inside' } }, 'say either which thing'],
    ['it is chosen in no way', { set: {} }, 'say either which thing'],
    [
      'its options name no answer',
      { set: { fits: 'places/outside', options: { wall: 'low' } }, begin: foggy },
      'under the id of the resource',
    ],
    [
      'its options are for something else of the same owner',
      { set: { fits: 'places/outside', options: { ...outside.options, 'moor/yrad': {} } }, begin: foggy },
      'has options for "moor/yrad", and gets "moor/yard"',
    ],
  ])('is refused when %s', (_, change, complaint) => {
    expect(problemsOf(change)).toContain(complaint)
  })
})

describe('what nobody states', () => {
  test('is refused, and everything that is missing is named', () => {
    const problems = problemsOf({ set: { id: 'moor/yard' } })
    expect(problems).toContain('does not say its "wall": low, high')
    expect(problems).toContain('nothing says where "stage.fog" begins')
  })

  test('is a shared default where there is one, and the cut remembers which were leaned on', () => {
    const whats = (change: ShotChange) =>
      attempt(change)
        .cut.assumed.map(({ what }) => what)
        .join('\n')
    for (const what of ['"size" of "gate"', 'the start of', 'the usual time of', 'the usual curve of']) {
      expect(whats({})).toContain(what)
    }
    const stated = {
      cast: { gate: { id: 'library/gate', options: { size: 'small' } } },
      begin: { 'gate.slide': 'shut' },
      beats: [],
    }
    expect(whats(stated)).toBe('')
  })

  test('is remembered as not approved, whatever approved default sounds the same elsewhere', () => {
    const size = { values: ['tiny'], default: { value: 'tiny', because: 'Nobody has seen it.', approved: null } }
    const wicket = resource('moor/wicket', { ...gate.definition, options: { size } })
    const film = gateFilm({ beats: [] })
    const [shot] = film.shots
    const other = gateFilm({ beats: [], cast: { gate: { id: 'moor/wicket' } } }).shots[0]
    if (!(shot && other)) throw new Error('no shot')
    for (const shots of [
      [shot, { ...other, id: 'two' }],
      [{ ...other, id: 'two' }, shot],
    ]) {
      const compiler = new ProductionCompiler(new Catalogue([...catalogue.all, wicket]), bound, standard)
      const { assumed } = compiler.compile({ ...film, shots }, words, { speech: speech() })
      const sizes = assumed.filter(({ what }) => what === '"size" of "gate"')
      expect(new Set(sizes.map(({ approved }) => approved))).toEqual(new Set([null, '2026-12-17']))
    }
  })
})

test('what a thing contains is told what was chosen for it, however deep', () => {
  type Options = Record<string, { values: string[] }>
  const size = { size: { values: ['small', 'large'] } }
  // Each has its own name for it, so what is told must come from whatever is next to it, and not from the outermost.
  const holds = (own: Options, inner: string, options: Record<string, string>): ResourceDefinition => ({
    ...bare,
    summary: 'A shed',
    parts: {},
    marks: { floor: 'Its floor' },
    options: own,
    contains: { inner: { id: inner, on: 'floor', options } },
  })
  const sheds = new Catalogue([
    ...catalogue.all,
    resource('moor/shed', holds(size, 'moor/crate', { girth: '{size}' })),
    resource('moor/crate', holds({ girth: size.size }, 'library/gate', { size: '{girth}' })),
  ])
  const film = gateFilm({ set: { id: 'moor/shed', options: { size: 'large' } } })
  const { cast } = stageOf(
    only(new ProductionCompiler(sheds, style, standard).compile(film, words, { speech: speech() })),
  )
  expect(['stage', 'stage.inner', 'stage.inner.inner'].map((path) => cast[path]?.options)).toEqual([
    { size: 'large' },
    { girth: 'large' },
    { size: 'large' },
  ])
})

describe('a light that a film works', () => {
  const { stage: look } = style.layers as { stage: object }
  const window = {
    summary: 'What comes in from outside',
    positions: { clouded: 0.1, full: 1 },
    mix: 'multiply',
    rest: 'full',
  }
  const dimmable = { ...style, layers: { stage: { ...look, lights: { evening: { window } } } } } as typeof style
  const lit = (light: string, change: ShotChange = {}) => {
    const compiler = new ProductionCompiler(catalogue, dimmable, standard)
    return compiler.attempt(gateFilm({ light, ...change }), words, { speech: speech() })
  }

  test('has a control for each lamp that its look says may be moved, at its usual strength unless told', () => {
    const { cut, problems } = lit('evening')
    expect(problems).toEqual([])
    expect(new Set(stageOf(only(cut)).lamps.window)).toEqual(new Set([1]))
    const dark = lit('evening', { begin: { 'stage.light.window': 'clouded' } })
    expect(stageOf(only(dark.cut)).lamps.window?.[0]).toBe(0.1)
  })

  test('has none in any other light', () => {
    expect(stageOf(only(lit('midday').cut)).lamps).toEqual({})
    const { problems } = lit('midday', { begin: { 'stage.light.window': 'clouded' } })
    expect(problems.join()).toContain('"stage.light.window"')
  })
})

describe('who stands where', () => {
  const small = { id: 'library/gate', options: { size: 'small' } }

  test('is wherever it was built, unless the film says otherwise', () => {
    expect(stage({}).cast.gate?.stand).toBeNull()
    const moved = { gate: { ...small, at: [1, 2, 3], turn: [0, 0, 90] } }
    expect(stage({ cast: moved }).cast.gate?.stand).toEqual({ on: null, at: [1, 2, 3], turn: [0, 0, 90], size: 1 })
  })

  test.each([{ at: [1, 0, 0] }, { turn: [0, 0, 5] }, { size: 2 }])('may be told only %j', (told) => {
    const here = { on: null, at: [0, 0, 0], turn: [0, 0, 0], size: 1 }
    expect(stage({ cast: { gate: { ...small, ...told } } }).cast.gate?.stand).toEqual({ ...here, ...told })
  })

  test('may be a mark of anything else there, however deep', () => {
    const { cast } = stage({
      set: outside,
      begin: foggy,
      cast: { gate: { ...small, on: 'stage.lamp.hook', size: 0.5 } },
    })
    expect(Object.keys(cast)).toEqual(['stage', 'stage.lamp', 'gate'])
    expect(cast['stage.lamp']?.stand).toMatchObject({ on: 'stage.corner', at: [0, 0, 2] })
    expect(cast.gate?.stand).toEqual({ on: 'stage.lamp.hook', at: [0, 0, 0], turn: [0, 0, 0], size: 0.5 })
  })

  test.each([
    ['a mark that is not there', { gate: { ...small, on: 'stage.hook' } }, 'no mark "stage.hook"'],
    ['itself', { gate: { ...small, on: 'gate.post' } }, 'stands on something that stands on it'],
    [
      'what stands on it',
      { gate: { ...small, on: 'other.post' }, other: { ...small, on: 'gate.post' } },
      'stands on it',
    ],
    ['nothing, under the name of the stage', { gate: small, stage: small }, 'may be called "stage"'],
  ])('is not %s', (_, cast, complaint) => {
    expect(problemsOf({ cast })).toContain(complaint)
  })
})

test('a dressed member is drawn as the shape underneath, so a dress that changes nothing redraws nothing', () => {
  const dressed = stage({ cast: { gate: { id: 'moor/rusty-gate' } } })
  expect(dressed.cast.gate).toMatchObject({ id: gate.id, options: { size: 'large' } })
  expect(dressed).toEqual(stage({ cast: { gate: { id: gate.id, options: { size: 'large' } } } }))
  expect(problemsOf({ cast: { gate: { id: 'moor/rusty-gate', options: { size: 'small' } } } })).toContain('"size"')
  expect(room.id).toBe('library/room')
})
