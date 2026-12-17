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
    expect(cast.stage).toMatchObject({ id: 'moor/yard', options: { wall: 'low' }, fits: 'places/outside', stand: null })
    expect(new Set(controls.stage?.fog)).toEqual(new Set([1]))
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
    expect(whats({})).toMatch(/"size" of "gate"/)
    const stated = {
      cast: { gate: { id: 'library/gate', options: { size: 'small' } } },
      begin: { 'gate.slide': 'shut' },
      beats: [],
    }
    expect(whats(stated)).toBe('')
  })
})

describe('who stands where', () => {
  const small = { id: 'library/gate', options: { size: 'small' } }

  test('is wherever it was built, unless the film says otherwise', () => {
    expect(stage({}).cast.gate?.stand).toBeNull()
    const moved = { gate: { ...small, at: [1, 2, 3], turn: [0, 0, 90] } }
    expect(stage({ cast: moved }).cast.gate?.stand).toEqual({ on: null, at: [1, 2, 3], turn: [0, 0, 90], size: 1 })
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

test('a dressed member is drawn as the shape underneath, and remembers what the film called it', () => {
  const { cast } = stage({ cast: { gate: { id: 'moor/rusty-gate' } } })
  expect(cast.gate).toMatchObject({ id: gate.id, as: 'moor/rusty-gate', options: { size: 'large' } })
  expect(problemsOf({ cast: { gate: { id: 'moor/rusty-gate', options: { size: 'small' } } } })).toContain('"size"')
  expect(room.id).toBe('library/room')
})
