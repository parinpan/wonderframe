import { fitProfile, ProductionCompiler, type Profile, ProfileSchema, partOf } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import {
  catalogue,
  format,
  gateFilm,
  only,
  profile,
  type ShotChange,
  speech,
  stageOf,
  words,
} from './support/gate-film'
import { standard } from './support/standard'
import { at } from './support/verbs'

/* What a profile must say, and what happens to a film that needs more than it says. */

const { id, version, status, pacing, layers } = profile
const least = { id, version, status, pacing }

const attempt = (told: object, change: ShotChange = {}) =>
  new ProductionCompiler(catalogue, fitProfile(ProfileSchema.parse(told), format), standard).attempt(
    gateFilm(change),
    words,
    { speech: speech() },
  )
const gapsIn = (told: object, change?: ShotChange) =>
  attempt(told, change).problems.flatMap((problem) => /nothing about (\S+),/.exec(problem)?.[1] ?? [])

describe('a profile', () => {
  test('is whole with only its pace, and whatever is missing from that is named', () => {
    expect(ProfileSchema.parse(least)).toMatchObject({ ...least, layers: {}, extensions: {} })
    const { error } = ProfileSchema.safeParse({ id })
    expect(error?.issues.map(({ path }) => path[0])).toEqual(['version', 'status', 'pacing'])
  })

  test('may not say what nothing reads', () => {
    expect(ProfileSchema.safeParse({ ...least, framings: ['wide'] }).success).toBe(false)
  })

  test('keeps what it says to each extension out of what every film is made in', () => {
    const told: Profile = { ...profile, extensions: { 'renderer-ink': { nib: 2 } } }
    expect(fitProfile(told, format)).not.toHaveProperty('extensions')
    const Ink = z.strictObject({ nib: z.number() })
    expect(partOf(told, 'renderer-ink', Ink)).toEqual({ nib: 2 })
    expect(() => partOf(told, 'renderer-oil', Ink)).toThrow('"test" says nothing about renderer-oil')
    expect(() => partOf(told, 'renderer-ink', z.strictObject({ quill: z.string() }))).toThrow(
      /wrong about renderer-ink:/,
    )
  })
})

describe('a film is told every part that it needs and its profile leaves out', () => {
  const bare = { ...least, layers }

  test('at once', () => {
    expect(gapsIn(bare)).toEqual(['colour', 'standards', 'speech', 'type.captions', 'type.labels'])
  })

  test('and only those', () => {
    const { speech: voice, colour, standards, type } = profile
    expect(gapsIn({ ...bare, speech: voice, colour, standards, type })).toEqual([])
    const write = { verb: 'write', words: 'tag', at: 'top', seconds: 2 }
    const card: ShotChange = { layers: [], say: undefined, seconds: 2, beats: [at('start', write)] }
    expect(gapsIn({ ...bare, colour }, card)).toEqual(['standards', 'type.titles'])
    expect(gapsIn({ ...bare, colour, standards, type: { family: 'Any' } }, { ...card, beats: [] })).toEqual([])
  })
})

describe('what a stage asks for by name', () => {
  const lit = { light: 'evening', lightFor: 'gate.bolt', guide: 'lamp', creep: 'slow' }
  const [given] = gateFilm().shots[0]?.layers ?? []
  const stageWith = (change: object) => ({ layers: [{ kind: 'stage', ...given, ...change }] })

  test('comes out as the numbers that the profile gives it, and names for the look to answer', () => {
    const { light, lightFor, guide, creep, camera } = stageOf(only(attempt(profile, stageWith(lit)).cut))
    expect({ light, lightFor, guide, creep }).toEqual({ ...lit, creep: 0.04 })
    expect(camera[0]?.framing).toEqual(profile.layers.stage.framings.wide)
    const none = stageOf(only(attempt(profile).cut))
    expect(none).toMatchObject({ light: null, guide: null, creep: 0 })
  })

  test.each([
    [{ ...lit, creep: 'fast' }, 'the profile has no creep "fast"'],
    [{ ...lit, lightFor: 'gate.hinge' }, '"gate.hinge" is not an anchor'],
    [{ camera: { on: 'gate.whole', framing: 'far' } }, 'the profile has no framing "far"'],
  ])('is refused where nobody has it: %j', (change, problem) => {
    expect(attempt(profile, stageWith(change)).problems.join()).toContain(problem)
  })

  test.each(['light', 'lightFor', 'guide', 'creep'])('is never chosen for a film that does not say it: %s', (name) => {
    expect(attempt(profile, stageWith({ [name]: undefined })).problems.join()).toContain(name)
  })

  test('must be told in the way that stages read', () => {
    const odd = { ...profile, layers: { stage: { framings: { wide: { around: 'left' } } } } }
    expect(attempt(odd).problems.join()).toContain('the profile is wrong about layers of the kind "stage"')
  })
})
