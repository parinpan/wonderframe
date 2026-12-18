import { access, readdir, rm } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { packages, profileFilms, ROOT } from '../repository'
import { InventedWorkspace } from './support/invented-workspace'
import { cutOut, meanColour, type Picture, readPicture } from './support/picture'

/*
 * Proof 11: films are data. A film of words and one drawing is made from JSON and that drawing alone, with no code and
 * no renderer. And every film that a profile keeps, with its own characters on a stage, is data and pictures too, and
 * is drawn from them.
 */

const FILM = 'siphon'
const FOLDER = join(import.meta.dirname, 'films', FILM)

/** Where the drawing has water in its tube, worked out by hand: 710 pixels wide and tall, 185 across and 298 down. */
const WATER = { left: 365, top: 540, width: 8, height: 8 }
/** The colours of that water in the drawing, and of the ground in the look that the film chose. */
const [BLUE, GROUND] = [
  [159, 208, 255],
  [27, 27, 27],
]
const FADING = 12
const SHOWN = 60
/** The whole width of the picture, where the title belongs and where nothing does. */
const TITLE = { left: 0, top: 660, width: 1080, height: 260 }
const ABOVE_TITLE = { ...TITLE, top: 100 }

/** How far apart two colours are, in the channel where they differ most. */
function farthest(one: readonly number[], other: readonly number[]): number {
  return Math.max(...one.map((value, index) => Math.abs(value - (other[index] ?? 0))))
}

let workspace: InventedWorkspace
beforeEach(async () => {
  workspace = await InventedWorkspace.of([])
  await workspace.plantFilm(FOLDER)
})
afterEach(() => workspace.remove())

async function open() {
  const studio = await workspace.studio(FILM)
  return studio
}

test('a film of words and a drawing holds no code, and can be made', async () => {
  const files = (await readdir(FOLDER, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
  expect(files.map(({ name }) => extname(name)).sort()).toEqual(['.json', '.json', '.json', '.svg'])
  const studio = await open()
  expect((await studio.check()).unmeasured).toEqual([])
  await access(await studio.draft())
})

test('what it draws is what it says: the title in its place, and the drawing in its place, half there as it fades', async () => {
  const studio = await open()
  const [question, tube] = (await studio.compile()).shots
  const from = tube?.startFrame ?? 0
  const stills = await studio.stills([SHOWN, from + FADING, from + SHOWN], 'draft')
  const [titled, fading, shown] = await Promise.all(stills.map(readPicture))
  if (!(question && titled && fading && shown)) throw new Error('a still is missing')

  const isGround = (colour: readonly number[]) => farthest(colour, GROUND) < 1
  expect(isGround(meanColour(cutOut(titled, TITLE)))).toBe(false)
  expect(isGround(meanColour(cutOut(titled, ABOVE_TITLE)))).toBe(true)

  const opacity = tube?.layers[0]?.opacity[FADING] ?? 0
  expect(opacity).toBeGreaterThan(0.1)
  expect(opacity).toBeLessThan(0.9)
  for (const [still, solid] of [
    [fading, opacity],
    [shown, 1],
  ] as const) {
    const expected = GROUND.map((ground, index) => ground + ((BLUE[index] ?? 0) - ground) * solid)
    expect(farthest(meanColour(cutOut(still, WATER)), expected)).toBeLessThan(2)
  }
})

test('a film whose drawing is gone says so before anything is drawn', async () => {
  await rm(join(workspace.where.projects, FILM, 'pictures/siphon.svg'))
  await expect((await open()).check()).rejects.toThrow(`projects/${FILM} has no file "pictures/siphon.svg"`)
})

/** What a film may hold, by the ends of its files' names. Anything else would be code, or something no film needs. */
const DATA_AND_PICTURES = new Set(['.json', '.jsonl', '.svg', '.png', '.jpg', '.webp'])
/**
 * A film is drawn from its layers when this share of its picture changes once they are taken away. Its words stay, and
 * change nothing. The films kept so far drew a third of a picture at the least, and none at all with the compositor
 * broken.
 */
const DRAWN = 0.1
/** A pixel has changed when one of its channels moved this far, out of 255: more than noise and compression. */
const CHANGED = 24

/** The share of pixels that differ between two pictures of one size. */
function changedShare(one: Picture, other: Picture): number {
  const { channels, pixels } = one
  let changed = 0
  for (let at = 0; at < pixels.length; at += channels) {
    for (let channel = 0; channel < channels; channel += 1) {
      if (Math.abs((pixels[at + channel] ?? 0) - (other.pixels[at + channel] ?? 0)) > CHANGED) {
        changed += 1
        break
      }
    }
  }
  return changed / (pixels.length / channels)
}

/** A draft still from the middle of each shot. */
async function middleStills(kept: InventedWorkspace, id: string): Promise<Picture[]> {
  const studio = await kept.studio(id)
  const { shots } = await studio.compile()
  const middles = shots.map(({ startFrame, durationInFrames }) => startFrame + Math.floor(durationInFrames / 2))
  return Promise.all((await studio.stills(middles, 'draft')).map(readPicture))
}

interface Shots {
  readonly shots: readonly { readonly layers: unknown; readonly beats: unknown; readonly begin?: unknown }[]
}

/** A title card has nothing to move, and here that is the point. */
const BARE = { check: 'stillness', because: 'These are its words alone, to compare with the film.' }
const KEPT = await profileFilms(await packages())

test('a profile keeps films, so the test below has something to check', () => {
  expect(KEPT.length).toBeGreaterThan(0)
})

/** What a computer leaves in a folder by itself, by name. Any other file without an ending could be a script. */
const LEFT_BY_THE_SYSTEM = new Set(['.DS_Store'])

test.each(KEPT)('%s, a film that a profile keeps, holds only data and pictures, and is drawn from them', async (id) => {
  const kept = await InventedWorkspace.of([])
  try {
    // The film as it is here, every folder of it: the copy leaves out plates and caches, and code could hide there.
    const { folder, name } = kept.where.shelfOf(id)
    const here = join(ROOT, relative(kept.where.root, folder), name)
    const files = (await readdir(here, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
    const others = files.map(({ name: file }) => file).filter((file) => !LEFT_BY_THE_SYSTEM.has(file))
    expect(others.filter((file) => !DATA_AND_PICTURES.has(extname(file)))).toEqual([])

    const studio = await kept.studio(id)
    await studio.survey()
    expect((await studio.check()).unmeasured).toEqual([])
    const drawn = await middleStills(kept, id)

    // The same shots with nothing in them are title cards: the same words, over the profile's own background.
    const production = join(relative(kept.where.root, folder), name, 'production.json')
    await kept.rewrite(production, ({ shots, ...film }: Shots) => ({
      ...film,
      shots: shots.map(({ layers, beats, begin, ...shot }) => ({ ...shot, layers: [], beats: [], allow: [BARE] })),
    }))
    const bare = await middleStills(kept, id)
    const changed = drawn.map((still, shot) => changedShare(still, bare[shot] ?? still))
    const shares = changed.map((share) => share.toFixed(2)).join(', ')
    expect(
      changed.filter((share) => share < DRAWN),
      `the share of each picture that its layers drew: ${shares}`,
    ).toEqual([])
  } finally {
    await kept.remove()
  }
})
