import { describe, expect, test } from 'vitest'
import { Assembly, Catalogue, isAbout, type ResourceDefinition, ResourceSchema, unlevel } from '../src'

/* What a resource may say of itself, and how several become one. Nothing here is ever drawn. */

const cup = {
  summary: 'A cup',
  licence: 'invented',
  parts: { whole: 'All of it', rim: 'Its edge' },
  marks: { inside: 'Its bottom' },
  controls: { tilt: { summary: 'Tips over', positions: { up: 0, down: 1 }, mix: 'exclusive' } },
  options: { size: { values: ['small', 'large'] }, handle: { values: ['left', 'right'] } },
  reveals: { rim: { tipped: { control: 'tilt', to: 'down' } } },
  surfaces: { glaze: 'Outside', clay: 'Underneath' },
  forms: { any: './cup.any' },
} satisfies ResourceDefinition

const complaintsOf = (told: unknown) => ResourceSchema.safeParse(told).error?.issues.map(({ message }) => message) ?? []

describe('a definition', () => {
  test('may be a shape of its own, or somebody else’s, dressed', () => {
    expect(complaintsOf(cup)).toEqual([])
    expect(
      complaintsOf({ summary: 'Ours', licence: 'invented', from: 'kiln/cup', surfaces: { glaze: 'moss' } }),
    ).toEqual([])
  })

  const { positions, ...rest } = cup.controls.tilt
  const usual = { because: 'It stands up.', approved: null }
  test.each([
    [
      'a part that is not there is revealed',
      { reveals: { foot: { tipped: { control: 'tilt', to: 'down' } } } },
      '"foot"',
    ],
    [
      'a position that is not there reveals it',
      { reveals: { rim: { tipped: { control: 'tilt', to: 'off' } } } },
      '"off"',
    ],
    [
      'a control starts nowhere',
      { controls: { tilt: { ...cup.controls.tilt, default: { start: 'off', ...usual } } } },
      '"off"',
    ],
    [
      'a control rests in one place and starts in another',
      {
        controls: {
          tilt: {
            ...rest,
            positions: { up: 0, down: 9 },
            mix: 'add',
            rest: 'up',
            default: { start: 'down', ...usual },
          },
        },
      },
      'would never be used',
    ],
    ['a control has no position', { controls: { tilt: { ...rest, positions: {} } } }, 'at least one position'],
    [
      'a default is not offered',
      { options: { size: { values: ['small'], default: { value: 'huge', ...usual } } } },
      '"huge"',
    ],
    ['something stands on no mark', { contains: { spoon: { id: 'kiln/spoon', on: 'saucer' } } }, '"saucer"'],
    [
      'it hands on an option that it does not have',
      { contains: { spoon: { id: 'kiln/spoon', on: 'inside', options: { size: '{width}' } } } },
      '"width" on to "spoon"',
    ],
    ...(['add', 'multiply', 'exclusive'] as const).map((mix): [string, object, string] => [
      `a control rests where ${mix} changes something`,
      { controls: { tilt: { ...cup.controls.tilt, positions: { up: 0.5 }, rest: 'up', mix } } },
      'rest only where nothing changes',
    ]),
    [
      'a surface gives nothing, and says so as if it did',
      { surfaces: { glaze: { summary: 'Outside', gives: {} } } },
      'leave "gives" out',
    ],
    ['nothing can draw it', { forms: {} }, 'nothing could draw it'],
    ['it opens a file that is not beside it', { data: ['./../secret.txt'] }, 'beside this one'],
    ['it is drawn by a file that is not beside it', { forms: { any: '/elsewhere.py' } }, 'beside this one'],
  ])('is refused when %s', (_, change, complaint) => {
    expect(complaintsOf({ ...cup, ...change }).join()).toContain(complaint)
  })

  test('may say where a control changes nothing, and what there is to paint a surface with', () => {
    const controls = {
      ...cup.controls,
      lean: { summary: 'Leans', positions: { upright: 0, over: 9 }, rest: 'upright', mix: 'add' },
      swell: { summary: 'Swells', positions: { usual: 1 }, rest: 'usual', mix: 'multiply' },
    }
    const surfaces = { ...cup.surfaces, glaze: { summary: 'Outside', gives: { chips: 'Where it is chipped' } } }
    expect(complaintsOf({ ...cup, controls, surfaces, lamps: { candle: 'What is in it' } })).toEqual([])
  })

  test('is refused when a default has no reason, or never says whether the owner approved it', () => {
    const withDefault = (told: object) => ({ ...cup, options: { size: { values: ['small'], default: told } } })
    expect(complaintsOf(withDefault({ value: 'small', approved: null }))).not.toEqual([])
    expect(complaintsOf(withDefault({ value: 'small', because: 'It is the usual one.' }))).not.toEqual([])
    expect(complaintsOf(withDefault({ value: 'small', because: 'It is the usual one.', approved: 'yes' }))).not.toEqual(
      [],
    )
    expect(positions.up).toBe(0)
  })
})

const catalogueOf = (definitions: Readonly<Record<string, ResourceDefinition>>) =>
  new Catalogue(Object.entries(definitions).map(([id, definition]) => ({ id, folder: `/${id}`, definition })))

const tray = {
  summary: 'A tray',
  licence: 'invented',
  parts: { whole: 'All of it' },
  marks: { middle: 'Its middle' },
  surfaces: { wood: 'All of it' },
  forms: { any: './tray.any' },
} satisfies ResourceDefinition
const mossy = {
  summary: 'A mossy cup',
  licence: 'invented',
  from: 'kiln/cup',
  options: { handle: 'left' },
  surfaces: { glaze: 'moss' },
} satisfies ResourceDefinition
const served = {
  ...tray,
  contains: { cup: { id: 'wood/mossy', options: { size: 'large' }, on: 'middle', at: [0, 0, 1] } },
} satisfies ResourceDefinition
const trolley = {
  ...tray,
  contains: { tray: { id: 'kiln/served', on: 'middle', size: 0.5 } },
} satisfies ResourceDefinition
const all = { 'kiln/cup': cup, 'wood/mossy': mossy, 'kiln/served': served, 'kiln/trolley': trolley }

describe('putting a resource together', () => {
  test('a dressed one is the shape underneath, with other surfaces and fewer choices', () => {
    const [piece] = new Assembly('wood/mossy', 'mine', catalogueOf(all)).pieces
    expect(piece).toMatchObject({
      path: 'mine',
      resource: { id: 'kiln/cup' },
      surfaces: { glaze: 'moss', clay: 'clay' },
      settled: { handle: 'left' },
      stand: null,
    })
    expect(Object.keys(piece?.open ?? {})).toEqual(['size'])
  })

  test('what it contains may contain more, and everything is called by the way to it', () => {
    const assembly = new Assembly('kiln/trolley', 'stage', catalogueOf(all))
    expect(assembly.pieces.map(({ path, stand }) => [path, stand?.on ?? null])).toEqual([
      ['stage', null],
      ['stage.tray', 'stage.middle'],
      ['stage.tray.cup', 'stage.tray.middle'],
    ])
    expect(assembly.pieces[2]).toMatchObject({
      stand: { at: [0, 0, 1], turn: [0, 0, 0], size: 1 },
      settled: { handle: 'left', size: 'large' },
      surfaces: { glaze: 'moss' },
    })
    // Whoever put it there has chosen, so a film has nothing left to say.
    expect(assembly.pieces[2]?.open).toEqual({})
    expect(assembly.parts).toContain('stage.tray.cup.rim')
    expect(assembly.marks).toContain('stage.tray.cup.inside')
    expect(assembly.controls.map(([target]) => target)).toEqual(['stage.tray.cup.tilt'])
    expect(assembly.wayToReveal('stage.tray.cup.rim', 'tipped')).toEqual({ target: 'stage.tray.cup.tilt', to: 'down' })
    expect(assembly.wayToReveal('stage.tray.cup.rim', 'sliced')).toBeUndefined()
    expect(assembly.wayToReveal('stage.whole', 'tipped')).toBeUndefined()
  })

  test('it means what it says, and what the shape underneath says', () => {
    const meant = {
      'kiln/cup': { ...cup, fits: ['table/holder'] },
      'wood/mossy': { ...mossy, fits: ['table/ornament'] },
    }
    const { claims } = new Assembly('wood/mossy', 'mine', catalogueOf({ ...all, ...meant }))
    expect(claims.toSorted()).toEqual(['table/holder', 'table/ornament'])
  })

  test('a surface may have any name, even one that every object in JavaScript has', () => {
    const odd = { ...tray, surfaces: { constructor: 'All of it' } }
    const [piece] = new Assembly('kiln/odd', 'odd', catalogueOf({ 'kiln/odd': odd })).pieces
    expect(piece?.surfaces).toEqual({ constructor: 'constructor' })
  })

  test('the same thing may be in it twice', () => {
    const pair = {
      ...tray,
      contains: { one: { id: 'wood/mossy', on: 'middle' }, other: { id: 'wood/mossy', on: 'middle' } },
    }
    expect(new Assembly('kiln/pair', 'pair', catalogueOf({ ...all, 'kiln/pair': pair })).pieces).toHaveLength(3)
  })

  test.each([
    [
      'contains itself',
      { 'kiln/served': { ...served, contains: { more: { id: 'kiln/trolley', on: 'middle' } } } },
      'containing itself',
    ],
    ['dresses what is dressed', { 'kiln/trolley': { ...mossy, from: 'wood/mossy' } }, 'dressed already'],
    ['is made of something that is not there', { 'kiln/trolley': { ...mossy, from: 'kiln/jug' } }, 'no "kiln/jug"'],
    ['settles an option that is not there', { 'kiln/trolley': { ...mossy, options: { lid: 'on' } } }, 'lid=on'],
    [
      'settles it in a way that is not offered',
      { 'kiln/trolley': { ...mossy, options: { size: 'huge' } } },
      'size=huge',
    ],
    [
      'hands on a choice that what it contains does not have',
      {
        'kiln/trolley': {
          ...tray,
          options: { size: { values: ['small', 'vast'] } },
          contains: { cup: { id: 'kiln/cup', on: 'middle', options: { size: '{size}' } } },
        },
      },
      'size=vast',
    ],
    ['dresses a surface that is not there', { 'kiln/trolley': { ...mossy, surfaces: { lid: 'moss' } } }, '"lid"'],
  ])('one that %s is refused', (_, change, complaint) => {
    const catalogue = catalogueOf({ ...all, ...change } as Record<string, ResourceDefinition>)
    expect(() => new Assembly('kiln/trolley', 'stage', catalogue)).toThrow(complaint)
  })
})

test('a level place is level nearly everywhere, at the height it should be', () => {
  const place = { height: 0, width: 1, depth: 1, within: 0.01, share: 0.75 }
  expect(unlevel(place, { heights: [0, 0.005, -0.005, 0.4] })).toBeUndefined()
  expect(unlevel(place, { heights: [0, 0, 0.4, null] })).toContain('50%')
  expect(unlevel(place, { heights: [0.5, 0.5, 0.5, 0.5] })).toContain('0%')
  expect(unlevel(place, { heights: [-0.4, -0.4, -0.4, -0.4] })).toContain('0%')
  expect(unlevel(place, { heights: [] })).toBeDefined()
})

test('a search finds only what is about every word', () => {
  const [found] = catalogueOf({ 'kiln/cup': cup }).all
  if (!found) throw new Error('no cup')
  expect(isAbout(found, ['cup', 'RIM'])).toBe(true)
  expect(isAbout(found, ['cup', 'saddle'])).toBe(false)
})
