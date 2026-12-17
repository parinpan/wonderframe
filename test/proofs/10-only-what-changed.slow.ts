import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { FLAT, type InventedWorkspace } from './support/invented-workspace'
import { likeness, readPicture } from './support/picture'
import { BETTER_CHEST, BETTER_STONE, sharedWorld, WORLD } from './support/shared-world'

/*
 * Proof 10: only what changed is drawn again, and a film drawn bit by bit is the film that a clean start would give.
 */

const FILM = 'garden'
/** Every one of them would say the same, more slowly. */
const EVERY = 3
const CHEST = `${WORLD}/resources/chest`

const opened: InventedWorkspace[] = []
async function world(renderer: string): Promise<InventedWorkspace> {
  const workspace = await sharedWorld(renderer)
  opened.push(workspace)
  return workspace
}
beforeEach(() => {
  opened.length = 0
})
afterEach(() => Promise.all(opened.map((workspace) => workspace.remove())))

interface Made {
  readonly file: string
  readonly ms: number
}

/** Draws the film as a new command would, and returns when each picture was made, by its shot and frame. */
async function drawn(workspace: InventedWorkspace): Promise<Map<string, Made>> {
  const made = new Map<string, Made>()
  for (const { artist, drawing, shot } of await (await workspace.studio(FILM)).everythingDrawn()) {
    const frames = Array.from({ length: Math.ceil(shot.durationInFrames / EVERY) }, (_, index) => index * EVERY)
    const { files } = await artist.work.session.draw(drawing, 'draft', frames)
    for (const [name, file] of Object.entries(files)) {
      made.set(`${shot.id}/${name}`, { file, ms: (await stat(file)).mtimeMs })
    }
  }
  return made
}

const fresh = (after: ReadonlyMap<string, Made>, before: ReadonlyMap<string, Made>) =>
  [...after].filter(([name, { ms }]) => before.get(name)?.ms !== ms).map(([name]) => name)

/** Everything near the film that it does not use. */
async function changeWhatItDoesNotUse(workspace: InventedWorkspace): Promise<void> {
  await workspace.plant(`${WORLD}/resources/lamp`, { 'resource.json': { nonsense: true }, 'lamp.py': 'syntax error (' })
  await workspace.plant('projects/kitchen', { 'words/en.json': { pantry: 'Cheese.', lunch: 'Lift the {lid}lid.' } })
  await workspace.rewrite(`${WORLD}/package.json`, (manifest: object) => ({ ...manifest, version: '1.0.1' }))
  await workspace.rewrite(`${WORLD}/profile.json`, (told: Daylight) => {
    const look = structuredClone(told)
    look.version = '1.0.1'
    look.layers.stage.framings.sideways = { around: 90, above: 5, focal: 40, fstop: 4, fill: 0.5 }
    for (const part of Object.values(look.extensions)) if (part.surfaces) part.surfaces.moss = part.surfaces.timber
    return look
  })
}
interface Daylight {
  version: string
  layers: { stage: { framings: Record<string, object> } }
  extensions: Record<string, { surfaces?: Record<string, unknown> }>
}

describe.each([
  ['flat', Number.POSITIVE_INFINITY],
  ['blender', 60],
] as const)('in %s', (renderer, alike) => {
  test('nothing is drawn twice, whatever else changes', async () => {
    const workspace = await world(renderer)
    const first = await drawn(workspace)
    expect(first.size).toBeGreaterThan(25)
    expect(fresh(await drawn(workspace), first)).toEqual([])
    await changeWhatItDoesNotUse(workspace)
    expect(fresh(await drawn(workspace), first)).toEqual([])
  })

  test('and its lock holds, until something in it changes', async () => {
    const workspace = await world(renderer)
    const lock = async () => (await workspace.studio(FILM)).lock()
    await lock()
    expect(await lock()).toEqual([])
    await changeWhatItDoesNotUse(workspace)
    expect(await lock()).toEqual([])
    await workspace.plant(CHEST, { 'chest.glb': BETTER_CHEST })
    await expect(lock()).rejects.toThrow('daylight/chest changed, and daylight is still 1.0.1')
    await workspace.rewrite(`${WORLD}/package.json`, (manifest: object) => ({ ...manifest, version: '1.1.0' }))
    const said = await lock()
    expect(said).toContain('treasure/stage: its files changed')
    expect(said).toContain(`${CHEST}/chest.glb was edited (treasure/stage)`)
    expect(said).toHaveLength(2)
  })

  test('a thing that changed is drawn again where it is, and ends as a clean start would', async () => {
    const [workspace, clean] = [await world(renderer), await world(renderer)]
    const first = await drawn(workspace)
    for (const each of [workspace, clean]) await each.plant(CHEST, { 'chest.glb': BETTER_CHEST })
    const second = await drawn(workspace)
    const again = fresh(second, first)
    expect(again.length).toBeGreaterThan(15)
    expect(again).toEqual([...first.keys()].filter((name) => name.startsWith('treasure/')))

    const whole = await drawn(clean)
    expect([...second.keys()]).toEqual([...whole.keys()])
    let worst = Number.POSITIVE_INFINITY
    for (const [name, { file }] of second) {
      worst = Math.min(worst, likeness(await readPicture(file), await readPicture(whole.get(name)?.file ?? '')))
    }
    expect(worst).toBeGreaterThanOrEqual(alike)
  })
})

describe('a renderer is caught', () => {
  async function sabotaged(from: string, to: string): Promise<InventedWorkspace> {
    const workspace = await world('flat')
    const file = join(workspace.where.extensions, 'renderer-flat/index.ts')
    const text = await readFile(file, 'utf8')
    if (!text.includes(from)) throw new Error(`${FLAT} no longer contains "${from}"`)
    await writeFile(file, text.replace(from, to))
    return workspace
  }

  test('that does not notice a change', async () => {
    const workspace = await sabotaged('hash.update(await readFile(fileOf(asset)))', '')
    const first = await drawn(workspace)
    await workspace.plant(CHEST, { 'chest.glb': BETTER_CHEST })
    expect(fresh(await drawn(workspace), first)).toEqual([])
  })

  test('that draws again for no reason', async () => {
    const workspace = await sabotaged('JSON.stringify([plan, ', 'JSON.stringify([Date.now(), plan, ')
    const first = await drawn(workspace)
    expect(fresh(await drawn(workspace), first).length).toBeGreaterThan(0)
  })
})

test('two changes one after another are each drawn once', async () => {
  const workspace = await world('flat')
  const first = await drawn(workspace)
  await workspace.plant(CHEST, { 'chest.glb': BETTER_CHEST })
  const second = await drawn(workspace)
  await workspace.plant(`${WORLD}/resources/stone`, { 'stone.glb': BETTER_STONE })
  const third = await drawn(workspace)
  expect(fresh(third, second).every((file) => file.startsWith('rest/'))).toBe(true)
  expect(fresh(third, second).length + fresh(second, first).length).toBe(first.size)
})
