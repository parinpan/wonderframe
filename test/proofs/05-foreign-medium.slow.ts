import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { SAME_DB } from './support/furry-shot'
import { BAR, BAR_ACTIONS, BAR_AREA, BAR_LAYER, GAUGE_FILES, GAUGES } from './support/gauges'
import { DAYLIGHT, InventedWorkspace } from './support/invented-workspace'
import { cutOut, likeness, meanColour, type Picture, readPicture } from './support/picture'

/*
 * Proof 5: a kind of layer that nobody here has heard of, drawn live in memory by a player of its own, shows see-through
 * and masked over a 3D stage. It comes from a pack that exists only in this workspace. Everything else is a copy of
 * the repository, so no file of the engine, the compositor or the renderer has changed.
 */

const WIDTH = 1080
const HEIGHT = 1920
const HOP = { verb: 'run', target: 'ball.hop', to: 'up' }
const CHOSEN = { profile: 'daylight', framing: 'near', format: 'social/vertical', reviews: [], seconds: 3 }
/**
 * Names as long as each other, because they are spoken, and the ball hops on a word after them. The shots last as long
 * as each other too, because the camera creeps closer through the whole of one.
 */
const FILMS = [
  { id: 'alone', ...CHOSEN },
  { id: 'gauge', ...CHOSEN, packs: ['gauges'], inFront: [BAR_LAYER], actions: [HOP, ...BAR_ACTIONS] },
  { id: 'unplayed', ...CHOSEN, packs: ['silent'], inFront: [{ ...BAR_LAYER, kind: 'silent/bar' }] },
]
/** The bar is full by now. */
const LATE = 50

let workspace: InventedWorkspace
beforeAll(async () => {
  workspace = await InventedWorkspace.of(FILMS)
  await workspace.plantProfile(DAYLIGHT)
  await workspace.plantPack('gauges', GAUGES, GAUGE_FILES)
  await workspace.plantPack('silent', { layers: GAUGES.layers ?? {} }, GAUGE_FILES)
})
afterAll(() => workspace.remove())

async function frameOf(id: string): Promise<Picture> {
  const studio = await workspace.studio(id)
  await studio.refreshCatalogue()
  const [file = ''] = await studio.stills([LATE], 'final')
  return readPicture(file)
}

describe('a medium from outside', () => {
  test('shows see-through and masked over a stage, and changes nothing around it', async () => {
    const [stage, both] = [await frameOf('alone'), await frameOf('gauge')]
    const [left, top] = [BAR_AREA.left * WIDTH, BAR_AREA.top * HEIGHT]
    const [width, height] = [BAR_AREA.width * WIDTH, BAR_AREA.height * HEIGHT]

    const above = { left: 0, top: 0, width: WIDTH, height: top }
    expect(likeness(cutOut(stage, above), cutOut(both, above))).toBeGreaterThan(SAME_DB)
    const corner = { left, top, width: 40, height: 40 }
    expect(likeness(cutOut(stage, corner), cutOut(both, corner))).toBeGreaterThan(SAME_DB)

    const middle = { left: left + width / 2 - 50, top: top + height / 2 - 50, width: 100, height: 100 }
    const [behind, mixed] = [meanColour(cutOut(stage, middle)), meanColour(cutOut(both, middle))]
    for (const [channel, value] of mixed.entries()) {
      expect(Math.abs(value - ((behind[channel] ?? 0) + (BAR[channel] ?? 0)) / 2)).toBeLessThan(1.5)
    }
  })

  test('makes no files', async () => {
    const studio = await workspace.studio('gauge')
    await studio.refreshCatalogue()
    const { shots } = await studio.compile()
    expect(shots[0]?.layers.map(({ content }) => content.source?.files)).toEqual([undefined, {}])
  })

  test('that brought nothing to show itself with is refused before anything is drawn', async () => {
    const studio = await workspace.studio('unplayed')
    await studio.refreshCatalogue()
    await expect(studio.check()).rejects.toThrow('the compositor cannot show "bar": no player "gauges/bar"')
  })
})
