import { Catalogue, type CutShot, type Edges, type LayerPlan, type Place, type Survey } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { type Artist, LayerWork } from '../src/layer-work'

/* Who draws which layer, and how what they say is put together. Both kinds and both artists are invented. */

const NONE = new Catalogue([])
const AREA = { left: 100, top: 10, width: 50, height: 50 }

function layer(name: string, change: Partial<LayerPlan> = {}): LayerPlan {
  const content = { plan: name, source: null }
  return { name, kind: 'clay', renderer: null, area: AREA, mask: null, opacity: [1, 1], content, ...change }
}
const photo = (name: string) =>
  layer(name, { content: { plan: null, source: { player: 'still', files: {}, isKept: false, data: name } } })

function shotOf(layers: readonly LayerPlan[], wanted: CutShot['wanted'] = {}): CutShot {
  return { id: 'one', durationInFrames: 2, fps: 30, layers, wanted } as unknown as CutShot
}

interface Skills {
  readonly draws?: readonly string[]
  readonly player?: string
  readonly cannotMeasure?: boolean
  /** Of which layers it has no survey from before. */
  readonly forgot?: readonly string[]
}

/** Says of everything that it comes from here, so that a test can tell who was asked. */
function artist(
  name: string,
  { draws = ['clay'], player = 'frames', cannotMeasure, forgot = [] }: Skills = {},
): Artist {
  const surveyOf = (plan: unknown): Survey => ({
    shot: 'one',
    seconds: 0,
    parts: { [`${plan}.whole`]: [[0, 0, 1, 1]] as [number, number, number, number][] },
    hidden: { [`${plan}.whole`]: [[0, 0.25]] },
  })
  const places = async (_: unknown, targets: readonly string[]) => ({
    firstKey: -1,
    tracks: Object.fromEntries(targets.map((target) => [target, [[name.length, 0, 0]] as Place[]])),
  })
  const session = {
    survey: async ({ plan }: { plan: unknown }) => surveyOf(plan),
    draw: async ({ plan }: { plan: unknown }) => ({ player, files: {}, isKept: true, data: `${plan} by ${name}` }),
    ...(cannotMeasure ? {} : { places }),
    kept: {
      survey: async ({ plan }: { plan: unknown }) => (forgot.includes(String(plan)) ? undefined : surveyOf(plan)),
      places: async () => undefined,
      pictures: async () => ({ source: { player, files: {}, isKept: true, data: null }, standing: [] }),
    },
  }
  return { id: name, name, draws, player, reads: ['sketch'], work: { session, objection: undefined } }
}

const PLAYERS = ['frames', 'still']

describe('a film is told beforehand', () => {
  const trouble = (artists: readonly Artist[], layers: readonly LayerPlan[], wanted: CutShot['wanted'] = {}) =>
    new LayerWork(artists, PLAYERS).mismatches(shotOf(layers, wanted), NONE)

  test('nothing, when each layer has somebody', () => {
    expect(trouble([artist('ann'), artist('bob', { draws: ['wire'] })], [layer('a'), photo('b')])).toEqual([])
    expect(trouble([artist('ann'), artist('bob')], [layer('a', { renderer: 'bob' })])).toEqual([])
  })

  test('that nobody draws a kind, that two could, or that the one it asks for cannot', () => {
    expect(trouble([artist('ann', { draws: ['wire'] })], [layer('a')])).toEqual([expect.stringContaining('draws "a"')])
    expect(trouble([artist('ann'), artist('bob')], [layer('a')])).toEqual([expect.stringContaining('ann and bob')])
    expect(trouble([artist('ann')], [layer('a', { renderer: 'bob' })])).toHaveLength(1)
  })

  test('that nothing can show a picture', () => {
    expect(trouble([artist('ann', { player: 'hologram' })], [layer('a')])).toEqual([
      expect.stringContaining('no player "hologram"'),
    ])
  })

  test('that something is followed, and nobody can measure where it is', () => {
    const wanted = { a: { targets: ['a.whole'], firstKey: -1 } }
    expect(trouble([artist('ann')], [layer('a')], wanted)).toEqual([])
    expect(trouble([artist('ann', { cannotMeasure: true })], [layer('a')], wanted)).toHaveLength(1)
    expect(trouble([artist('ann')], [photo('a')], wanted)).toEqual([expect.stringContaining('follows "a.whole"')])
  })
})

test('each layer is drawn by its own artist, and keeps its place and everything that happens to it', async () => {
  const change = { renderer: 'bob', mask: { shape: 'ellipse' }, opacity: [0, 1] } as const
  const layers = [layer('a', { renderer: 'ann' }), photo('b'), layer('c', change)]
  const drawn = await new LayerWork([artist('ann'), artist('bob')], PLAYERS).draw(shotOf(layers), NONE, 'draft', [0])
  expect(drawn.map(({ name, source }) => [name, source.data])).toEqual([
    ['a', 'a by ann'],
    ['b', 'b'],
    ['c', 'c by bob'],
  ])
  expect(drawn[2]).toMatchObject({ area: AREA, mask: { shape: 'ellipse' }, opacity: [0, 1] })
})

test('what each artist saw is put together where its layer is, and is unknown while any of it is', async () => {
  const shot = shotOf([layer('a'), layer('c')])
  const { sight } = await new LayerWork([artist('ann')], PLAYERS).survey(shot, NONE, { isCalibrated: false })
  const moved: Edges = [100, 10, 101, 11]
  expect(sight).toEqual({
    parts: { 'a.whole': [moved], 'c.whole': [moved] },
    hidden: { 'a.whole': [[0, 0.25]], 'c.whole': [[0, 0.25]] },
  })
  const known = (forgot: string[]) => new LayerWork([artist('ann', { forgot })], PLAYERS).knownSight(shot, NONE)
  expect(await known([])).toEqual(sight)
  expect(await known(['c'])).toBeUndefined()
})

test('whoever measures what is followed is told to stop', async () => {
  const told: unknown[] = []
  const ann = artist('ann')
  const { places } = ann.work.session
  if (!places) throw new Error('ann cannot measure')
  ann.work.session.places = (...request) => {
    told.push(request[2])
    return places(...request)
  }
  const { signal: stop } = new AbortController()
  const shot = shotOf([layer('a')], { a: { targets: ['a.whole'], firstKey: -1 } })
  await new LayerWork([ann], PLAYERS).places(shot, NONE, { isKeptEnough: false, stop })
  expect(told).toEqual([stop])
})

test('what is followed is measured by whoever draws it, in every layer', async () => {
  const layers = [layer('a', { renderer: 'ann' }), layer('c', { renderer: 'robert' })]
  const wanted = { a: { targets: ['a.whole'], firstKey: -1 }, c: { targets: ['c.whole'], firstKey: -1 } }
  const work = new LayerWork([artist('ann'), artist('robert')], PLAYERS)
  expect((await work.places(shotOf(layers, wanted), NONE, { isKeptEnough: false }))?.tracks).toEqual({
    'a.whole': [['ann'.length, 0, 0]],
    'c.whole': [['robert'.length, 0, 0]],
  })
})

describe('what a film asks for by what it means', () => {
  const thing = (id: string, forms: Readonly<Record<string, string>> = { sketch: './x' }) => ({
    id,
    folder: `/${id}`,
    definition: { summary: id, licence: 'invented', parts: {}, surfaces: {}, forms },
  })
  const things = new Catalogue([thing('yard/bench'), thing('yard/wall'), thing('yard/post', { knitted: './x' })])
  const meanings = { 'any/seat': { summary: 'Level', level: { height: 0, width: 1, depth: 1, within: 0.1, share: 1 } } }
  const using = (...ids: string[]) => {
    const uses = ids.map((id) => ({ id, options: {}, surfaces: {}, fits: 'any/seat' }))
    return shotOf([layer('a', { content: { plan: 'a', source: null, uses } })])
  }
  /** The bench is level, and nothing else is. */
  const inspect = async ({ resource }: { readonly resource: { readonly id: string } }) => ({
    heights: [resource.id === 'yard/bench' ? 0 : 3],
    surfaces: [],
    lamps: [],
  })
  const measuring = (session: object = { inspect }) => {
    const ann = artist('ann')
    Object.assign(ann.work.session, session)
    return new LayerWork([ann], PLAYERS)
  }
  const shots = [using('yard/bench', 'yard/wall')]

  test('is held to it, every single one', async () => {
    const { problems, unmeasured } = await measuring().claims(shots, things, meanings, { isKeptEnough: false })
    expect(problems).toEqual([expect.stringContaining('"yard/wall" says that it fits "any/seat"')])
    expect(unmeasured).toEqual([])
    const swapped = [using('yard/wall', 'yard/bench')]
    expect((await measuring().claims(swapped, things, meanings, { isKeptEnough: false })).problems).toHaveLength(1)
  })

  test('is not measured by a check, which says so, unless it was before', async () => {
    const how = { isKeptEnough: true }
    const unknown = await measuring().claims(shots, things, meanings, how)
    expect(unknown).toEqual({ problems: [], unmeasured: [expect.any(String), expect.any(String)] })
    const known = await measuring({ inspect, kept: { inspect } }).claims(shots, things, meanings, how)
    expect(known).toEqual({ problems: [expect.stringContaining('yard/wall')], unmeasured: [] })
  })

  test('is a problem when nobody can measure it', async () => {
    const { problems } = await measuring({}).claims(shots, things, meanings, { isKeptEnough: true })
    expect(problems).toEqual([expect.stringContaining('cannot measure'), expect.stringContaining('cannot measure')])
  })

  test('must have a form that its renderer reads, and is drawn from the one it reads best', () => {
    expect(measuring().mismatches(using('yard/post'), things)).toEqual([
      'one: ann cannot build "yard/post": it reads sketch, and this is knitted',
    ])
    const both = new Catalogue([thing('yard/post', { knitted: './x', sketch: './y' })])
    const picky: Artist = { ...artist('ann'), reads: ['sketch', 'knitted'] }
    const [commission] = new LayerWork([picky], PLAYERS).commissions(using('yard/post'), both)
    expect(commission?.drawing.assets['yard/post']?.form).toBe('sketch')
  })
})
