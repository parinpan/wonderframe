import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { type InventedWorkspace, keysOf, openFilm } from './support/invented-workspace'
import { BETTER_CHEST, FILMS, type SharedFilm, sharedWorld, WORLD } from './support/shared-world'

/*
 * Proof 15: two unrelated films use one profile's things, place, behaviour, tools and conventions without a copy of
 * any. What one film adjusts stays in it. What the profile changes reaches exactly the shots that use it, in both.
 */

const ADJUSTED = 'layers.stage.framings.near.fill'

let workspace: InventedWorkspace
beforeEach(async () => {
  workspace = await sharedWorld('blender')
})
afterEach(() => workspace.remove())

const open = (id: SharedFilm) => openFilm(workspace.where.root, id)
const keys = (id: SharedFilm) => keysOf(workspace.where.root, id)

async function hashesIn(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const files = entries.filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name))
  return Promise.all(
    files.map(async (file) =>
      createHash('sha256')
        .update(await readFile(file))
        .digest('hex'),
    ),
  )
}

test('both use what the profile has, and neither holds a copy', async () => {
  const uses = new Map<string, Set<string>>()
  for (const id of ['garden', 'kitchen'] as const) {
    const { shots } = await (await workspace.studio(id)).compile()
    const layers = shots.flatMap((shot) => shot.layers)
    uses.set(id, new Set(layers.flatMap(({ content }) => (content.uses ?? []).map((use) => use.id))))
    expect(await readFile(join(workspace.where.projects, id, 'production.json'), 'utf8')).toContain('daylight/wave')
  }
  expect([...(uses.get('garden') ?? [])].sort()).toEqual(['daylight/board', 'daylight/chest', 'daylight/stone'])
  expect(uses.get('kitchen')).toEqual(uses.get('garden'))
  const theirs = new Set(await hashesIn(join(workspace.where.root, WORLD)))
  const own = await hashesIn(workspace.where.projects)
  expect(own).toHaveLength(6)
  expect(own.filter((hash) => theirs.has(hash))).toEqual([])
})

test('what one film adjusts changes that film, and nothing else', async () => {
  const [garden, kitchen, world] = [
    await open('garden'),
    await open('kitchen'),
    await hashesIn(join(workspace.where.root, WORLD)),
  ]
  const before = await keys('garden')
  const override = { profile: 'daylight', path: ADJUSTED, value: 0.5, why: 'The treasure should look small.' }
  await workspace.rewrite('projects/garden/project.json', (choices: object) => ({ ...choices, overrides: [override] }))
  expect(await open('garden')).not.toBe(garden)
  const after = await keys('garden')
  expect(after.treasure).not.toBe(before.treasure)
  expect(after.rest).toBe(before.rest)
  expect(await open('kitchen')).toBe(kitchen)
  expect(await hashesIn(join(workspace.where.root, WORLD))).toEqual(world)
})

test('and an adjustment made in the profile instead is caught, because it reaches the other', async () => {
  const kitchen = await open('kitchen')
  await workspace.rewrite(`${WORLD}/profile.json`, (told: Look) => {
    const look = structuredClone(told)
    look.layers.stage.framings.near.fill = 0.5
    return look
  })
  expect(await open('kitchen')).not.toBe(kitchen)
})
interface Look {
  layers: { stage: { framings: { near: { fill: number } } } }
}

test.each([
  ['its shape', 0, () => workspace.plant(`${WORLD}/resources/chest`, { 'chest.glb': BETTER_CHEST })],
  [
    'a colour',
    0,
    () =>
      workspace.rewrite(`${WORLD}/profile.json`, (told: Colours) => {
        const look = structuredClone(told)
        look.extensions['renderer-blender'].surfaces.accent.tone = 0.2
        return look
      }),
  ],
] as const)(
  'a change to %s of a shared thing reaches exactly the shots with it, in both films',
  async (_, which, change) => {
    const before = { garden: await keys('garden'), kitchen: await keys('kitchen') }
    await change()
    for (const [id, shots] of Object.entries(FILMS) as [SharedFilm, readonly string[]][]) {
      const after = await keys(id)
      const changed = Object.keys(after).filter((shot) => after[shot] !== before[id][shot])
      expect(changed).toEqual([shots[which]])
    }
  },
)
interface Colours {
  extensions: { 'renderer-blender': { surfaces: { accent: { tone: number } } } }
}
