import { access, readdir, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { InventedWorkspace } from './support/invented-workspace'
import { cutOut, meanColour, readPicture } from './support/picture'

/*
 * Proof 11, its first half: a film of words and one drawing is made from JSON and that drawing alone, with no code and
 * no renderer. The other half needs a profile's own character, and waits for the profile to have one.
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
  await studio.refreshCatalogue()
  return studio
}

test('a film of words and a drawing holds no code, and can be made', async () => {
  const files = (await readdir(FOLDER, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
  expect(files.map(({ name }) => extname(name)).sort()).toEqual(['.json', '.json', '.json', '.svg'])
  const studio = await open()
  expect((await studio.check()).unmeasured).toEqual([])
  await access(await studio.film('draft'))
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
