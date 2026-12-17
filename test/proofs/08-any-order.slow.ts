import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { exists } from '../repository'
import { framesOfVideo } from './support/film-frames'
import { BLENDER, FurryStudio, SAME_DB, worst } from './support/furry-shot'
import { BAR_ACTIONS, BAR_LAYER, FORGETFUL_PLAYER, GAUGE_FILES, GAUGES } from './support/gauges'
import { DAYLIGHT, InventedWorkspace } from './support/invented-workspace'
import { type Picture, readPicture } from './support/picture'

/*
 * Proof 8: a frame is the same picture however it came to be drawn. GPU renders never repeat exactly,
 * so "the same" is 60 dB. Two runs of one command differ by about as much.
 */

const FRAMES = [0, 5, 9, 12, 17, 23]
const SHUFFLED = [12, 23, 0, 17, 5, 9]
const HALVES = [FRAMES.filter((_, index) => index % 2 === 0), FRAMES.filter((_, index) => index % 2 === 1)]

// Never skipped: a proof that did not run must not look like one that passed.
if (!(await exists(BLENDER))) throw new Error(`there is no Blender at ${BLENDER}; set BLENDER_PATH`)

describe('in Blender', () => {
  let studio: FurryStudio
  beforeEach(async () => {
    studio = await FurryStudio.open()
  })
  afterEach(() => studio.close())

  test('frames match in any order, split between processes, alone, and from the cache', async () => {
    const inOrder = await studio.draw('in-order', FRAMES)
    const shuffled = await studio.draw('shuffled', SHUFFLED)
    const halves = await Promise.all(HALVES.map((frames, half) => studio.draw(`half-${half}`, frames)))
    const alone = await studio.draw('alone', [12])
    const cached = await studio.draw('in-order', FRAMES)

    expect(worst(inOrder, shuffled)).toBeGreaterThan(SAME_DB)
    expect(worst(inOrder, new Map(halves.flatMap((half) => [...half])))).toBeGreaterThan(SAME_DB)
    expect(worst(alone, inOrder)).toBeGreaterThan(SAME_DB)
    expect(worst(inOrder, cached)).toBe(Number.POSITIVE_INFINITY)
  })

  test('a renderer whose fur depends on the first frame drawn is caught', async () => {
    await studio.sabotage('renderer/engine/plates.py', 'rendering.warm_up(scene, publisher.work)', 'pass')
    const inOrder = await studio.draw('in-order', FRAMES)
    const shuffled = await studio.draw('shuffled', SHUFFLED)
    expect(worst(inOrder, shuffled)).toBeLessThan(SAME_DB)
  })
})

/** A video is squeezed, so even a right frame differs a little: they measured 41 dB, and the planted mistake 24. */
const SQUEEZED_DB = 35

/** The bar begins to fill on frame 37 and is full by 52, so it can be seen in each of these. */
const MOMENTS = [40, 44, 48, 57]

describe('in a finished film with a layer drawn live', () => {
  let workspace: InventedWorkspace
  beforeEach(async () => {
    const film = {
      id: 'flat',
      profile: 'daylight',
      format: 'social/vertical',
      reviews: [],
      packs: ['gauges'],
      seconds: 2,
    }
    workspace = await InventedWorkspace.of([{ ...film, isFlat: true, inFront: [BAR_LAYER], actions: BAR_ACTIONS }])
    await workspace.plantProfile(DAYLIGHT)
  })
  afterEach(() => workspace.remove())

  async function stills(frames: readonly number[]): Promise<Map<number, Picture>> {
    const files = await (await workspace.studio('flat')).stills(frames, 'draft')
    const pictures = files.map(async (file, index) => [frames[index] ?? 0, await readPicture(file)] as const)
    return new Map(await Promise.all(pictures))
  }

  /** Frames drawn one by one, in either direction, and by several browsers at once as a video is. */
  async function everyWay() {
    await (await workspace.studio('flat')).refreshCatalogue()
    const alone = await stills(MOMENTS)
    const backwards = await stills(MOMENTS.toReversed())
    const video = await framesOfVideo(await (await workspace.studio('flat')).film('draft'), MOMENTS)
    return { alone, backwards, video }
  }

  test('frames match in any order, and in the video', async () => {
    await workspace.plantPack('gauges', GAUGES, GAUGE_FILES)
    const { alone, backwards, video } = await everyWay()
    expect(worst(alone, backwards)).toBe(Number.POSITIVE_INFINITY)
    expect(worst(alone, video)).toBeGreaterThan(SQUEEZED_DB)
  })

  test('a player that remembers how often it drew is caught', async () => {
    await workspace.plantPack('gauges', GAUGES, { ...GAUGE_FILES, 'player.tsx': FORGETFUL_PLAYER })
    const { alone, video } = await everyWay()
    expect(worst(alone, video)).toBeLessThan(SQUEEZED_DB)
  })
})
