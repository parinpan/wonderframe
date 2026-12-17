import { cp, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  type Asset,
  Catalogue,
  type CompositorSession,
  type Drawing,
  type DrawnLayer,
  type FilmIngredients,
  type FilmShot,
  type RenderSession,
} from '@wonderframe/core'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { differences, hashOfData } from '../src/film-lock'
import { type LockedParts, stateOf } from '../src/film-state'

/** One shot with a drawing of somebody's, a photo through a torn mask, and a voice. */
const FILES = { 'voice.wav': 'la', 'photo.jpg': 'a photo', 'torn.png': 'a tear', 'other.png': 'a hole' }
let root = ''
beforeEach(async () => {
  root = await folder()
})
afterEach(() => rm(root, { recursive: true }))

async function folder(): Promise<string> {
  const path = await realpath(await mkdtemp(join(tmpdir(), 'wonderframe-state-')))
  for (const [name, text] of Object.entries(FILES)) await writeFile(join(path, name), text)
  return path
}

const AREA = { left: 0, top: 0, width: 10, height: 10 }
const HASH = 'a'.repeat(64)

interface Changes {
  readonly film?: Partial<FilmIngredients>
  readonly shot?: Partial<FilmShot>
  readonly photo?: Partial<DrawnLayer>
  readonly drawing?: Partial<Drawing>
  readonly renderer?: Awaited<ReturnType<NonNullable<RenderSession['madeFrom']>>>
  readonly artist?: string
  readonly compositor?: Awaited<ReturnType<NonNullable<CompositorSession['madeFrom']>>>
}

function photo(where: string): DrawnLayer {
  const source = { player: 'still', files: { 'photo.jpg': join(where, 'photo.jpg') }, isKept: true, data: { left: 1 } }
  return { name: 'photo', area: AREA, mask: { picture: join(where, 'torn.png') }, opacity: [1, 1], source }
}

function parts(changes: Changes = {}, where = root): LockedParts {
  const { renderer = { told: 'ink', files: { 'ink.ts': HASH }, tools: { pen: '1' } } } = changes
  const { compositor = { told: 'glue', files: { 'glue.ts': HASH }, tools: { glue: '1' } } } = changes
  const nothing = { player: 'frames', files: {}, isKept: true, data: null }
  const scene: DrawnLayer = { name: 'scene', area: AREA, mask: null, opacity: [1, 1], source: nothing }
  const shot = {
    id: 'one',
    startFrame: 0,
    durationInFrames: 2,
    layers: [scene, { ...photo(where), ...changes.photo }],
    labels: [],
    titles: [],
    captions: null,
    speech: { audioFile: 'voice.wav', text: 'La.' },
    ...changes.shot,
  } as unknown as FilmShot
  const film = {
    name: 'any',
    durationInFrames: 2,
    shots: [shot],
    style: { scale: 1 },
    players: {},
    projectPath: where,
    ...changes.film,
  } as unknown as FilmIngredients
  const drawing: Drawing = { kind: 'scene', plan: { x: 1 }, assets: {}, ...changes.drawing }
  const session = { madeFrom: async () => renderer } as unknown as RenderSession
  const artist = { id: changes.artist ?? 'pen', work: { session } }
  const commission = { layer: { name: 'scene' }, artist, drawing } as unknown as LockedParts['commissions'][string][0]
  return {
    id: 'film',
    root: where,
    film,
    compositor: { id: 'glue', session: { madeFrom: async () => compositor } as unknown as CompositorSession },
    commissions: { one: [commission] },
    catalogue: new Catalogue([]),
    packages: [],
    owners: [],
  }
}

const after = async (changes: Changes) => differences(await stateOf(parts()), await stateOf(parts(changes)))

test('says nothing about where the repository is', async () => {
  const elsewhere = await folder()
  try {
    expect(await stateOf(parts({}, elsewhere))).toEqual(await stateOf(parts()))
  } finally {
    await rm(elsewhere, { recursive: true })
  }
})

describe('notices', () => {
  const Arranged = 'one: its words, voice, timing or arrangement changed'
  const told = { told: 'ink', files: { 'ink.ts': HASH }, tools: { pen: '1' } }
  const glued = { told: 'glue', files: { 'glue.ts': HASH }, tools: { glue: '1' } }
  const still = (change: object) => ({ photo: { source: { ...photo(root).source, ...change } } })
  const changes: Record<string, [() => Changes, string]> = {
    'where a layer is': [() => ({ photo: { area: { ...AREA, left: 1 } } }), Arranged],
    'how solid it is': [() => ({ photo: { opacity: [1, 0.5] } }), Arranged],
    'the shape of its mask': [() => ({ photo: { mask: { shape: 'ellipse' } } }), Arranged],
    'another picture as its mask': [() => ({ photo: { mask: { picture: join(root, 'other.png') } } }), Arranged],
    'where a photo is in its layer': [() => still({ data: { left: 2 } }), 'one/photo: what it shows changed'],
    'who plays it': [() => still({ player: 'reel' }), 'one/photo: what it shows changed'],
    'what a renderer is asked for': [() => ({ drawing: { plan: { x: 2 } } }), 'one/scene: what it shows changed'],
    'another form of the same thing': [
      () => ({ drawing: { assets: { cup: { form: 'paint', resource: {} as Asset['resource'] } } } }),
      'one/scene: what it shows changed',
    ],
    'how a renderer was told to draw': [
      () => ({ renderer: { ...told, told: 'pencil' } }),
      'one/scene: its look changed',
    ],
    'another renderer': [() => ({ artist: 'brush' }), 'one/scene: its look changed'],
    'what a renderer is made of': [
      () => ({ renderer: { ...told, files: { 'ink.ts': 'b'.repeat(64) } } }),
      'ink.ts was edited (one/scene)',
    ],
    'what a renderer runs on': [() => ({ renderer: { ...told, tools: { pen: '2' } } }), 'pen is 2, and was 1'],
    'how a compositor was told to work': [
      () => ({ compositor: { ...glued, told: 'tape' } }),
      'the type, colours, volume, format or length changed',
    ],
    'what a compositor is made of': [
      () => ({ compositor: { ...glued, files: { 'glue.ts': HASH, 'more.ts': HASH } } }),
      'more.ts is used now, and was not (finish)',
    ],
    'what a compositor runs on': [() => ({ compositor: { ...glued, tools: {} } }), 'glue is gone, and was 1'],
    'how long the film is': [
      () => ({ film: { durationInFrames: 3 } }),
      'the type, colours, volume, format or length changed',
    ],
    'a layer that is gone': [() => ({ shot: { layers: [] } }), 'one/scene: is gone'],
    'the words of a title card': [
      () => ({ shot: { titles: [{ text: 'Tea' }] } as unknown as Partial<FilmShot> }),
      Arranged,
    ],
  }
  test.each(Object.entries(changes))('%s', async (_, [change, why]) => {
    expect(await after(change())).toContain(why)
  })

  test('an edited recording, photo or mask, and whose it is', async () => {
    const before = await stateOf(parts())
    for (const [file, whose] of [
      ['voice.wav', 'one'],
      ['photo.jpg', 'one/photo'],
      ['torn.png', 'one/photo'],
    ] as const) {
      const now = await folder()
      await writeFile(join(now, file), 'another')
      expect(differences(before, await stateOf(parts({}, now)))).toContain(`${file} was edited (${whose})`)
      await rm(now, { recursive: true })
    }
  })

  test('two parts of a picture that changed places', async () => {
    const both = (left: string, right: string) =>
      parts(still({ files: { left: join(root, left), right: join(root, right) } }))
    const said = differences(await stateOf(both('photo.jpg', 'torn.png')), await stateOf(both('torn.png', 'photo.jpg')))
    expect(said).toContain('one/photo: what it shows changed')
  })

  test('two files that changed places', async () => {
    const swapped = await folder()
    await cp(join(root, 'torn.png'), join(swapped, 'photo.jpg'))
    await cp(join(root, 'photo.jpg'), join(swapped, 'torn.png'))
    const said = differences(await stateOf(parts()), await stateOf(parts({}, swapped)))
    expect(said).toContain('one/photo: its files changed')
    await rm(swapped, { recursive: true })
  })
})

test("a resource that the film does not name, but whose code another's uses, is held to its owner's version", async () => {
  const used = { told: 'ink', files: { 'cups/resources/saucer/saucer.py': HASH }, tools: {} }
  const owners = [{ name: 'cups', folder: join(root, 'cups') }]
  const { resources } = await stateOf({ ...parts({ renderer: used }), owners })
  expect(Object.keys(resources)).toEqual(['cups/saucer'])
})

test('the order in which somebody wrote the names does not matter', () => {
  expect(hashOfData({ one: 1, two: [{ a: 1, b: 2 }] })).toBe(hashOfData({ two: [{ b: 2, a: 1 }], one: 1 }))
  expect(hashOfData({ list: [1, 2] })).not.toBe(hashOfData({ list: [2, 1] }))
})

test('a compositor that cannot say what it uses makes nothing that could be locked', async () => {
  const mute = { ...parts(), compositor: { id: 'glue', session: {} as CompositorSession } }
  await expect(stateOf(mute)).rejects.toThrow('glue cannot say what it makes pictures from')
})
