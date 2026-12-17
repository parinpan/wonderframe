import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { exists } from '../repository'
import { BLENDER, FurryStudio } from './support/furry-shot'
import { likeness, type Picture } from './support/picture'

/*
 * Proof 8: a frame is the same picture however it came to be drawn. GPU renders never repeat exactly,
 * so "the same" is 60 dB. Two runs of one command differ by about as much.
 */

const SAME_DB = 60
const FRAMES = [0, 5, 9, 12, 17, 23]
const SHUFFLED = [12, 23, 0, 17, 5, 9]
const HALVES = [FRAMES.filter((_, index) => index % 2 === 0), FRAMES.filter((_, index) => index % 2 === 1)]

let studio: FurryStudio
beforeEach(async () => {
  studio = await FurryStudio.open()
})
afterEach(() => studio.close())

/** The worst match over every frame. */
function worst(expected: ReadonlyMap<number, Picture>, drawn: ReadonlyMap<number, Picture>): number {
  return Math.min(
    ...[...expected].map(([frame, picture]) => {
      const other = drawn.get(frame)
      return other ? likeness(picture, other) : 0
    }),
  )
}

// Never skipped: a proof that did not run must not look like one that passed.
if (!(await exists(BLENDER))) throw new Error(`there is no Blender at ${BLENDER}; set BLENDER_PATH`)

describe('in Blender', () => {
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
    await studio.sabotage('renderer/engine/plates.py', 'rendering.warm_up(scene, folder)', 'pass')
    const inOrder = await studio.draw('in-order', FRAMES)
    const shuffled = await studio.draw('shuffled', SHUFFLED)
    expect(worst(inOrder, shuffled)).toBeLessThan(SAME_DB)
  })
})
