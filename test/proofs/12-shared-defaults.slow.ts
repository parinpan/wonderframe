import { afterEach, beforeEach, expect, test } from 'vitest'
import { type InventedWorkspace, keysOf } from './support/invented-workspace'
import { sharedWorld, WORLD } from './support/shared-world'

/*
 * Proof 12: changing a shared default changes no film that says what it wants, and names every film that does not. The
 * garden says where its chest's lid begins. The kitchen leaves that, and how the lid moves, to whoever made the chest.
 */

const CHEST = `${WORLD}/resources/chest/resource.json`
const APPROVED = { start: 'shut', seconds: 0.4, curve: 'settle', because: 'It is how lids are lifted.' }
type Default = typeof APPROVED & { readonly approved: string | null }

let workspace: InventedWorkspace
beforeEach(async () => {
  workspace = await sharedWorld('blender')
  await usually({ ...APPROVED, approved: '2026-12-17' })
  await workspace.rewrite('projects/kitchen/production.json', (film: Kitchen) => {
    const changed = structuredClone(film)
    const [, lunch] = changed.shots
    Reflect.deleteProperty(lunch.begin, 'hamper.open')
    lunch.beats[0].actions[0] = { verb: 'run', target: 'hamper.open', to: 'wide' }
    return changed
  })
})
afterEach(() => workspace.remove())

interface Kitchen {
  shots: [object, { begin: object; beats: [{ actions: [object, object] }] }]
}
interface Chest {
  controls: { open: object }
}

function usually(told: Default): Promise<void> {
  return workspace.rewrite(CHEST, (chest: Chest) => ({
    ...chest,
    controls: { ...chest.controls, open: { ...chest.controls.open, default: told } },
  }))
}

const keys = async () => {
  const { root } = workspace.where
  return { garden: await keysOf(root, 'garden'), kitchen: await keysOf(root, 'kitchen') }
}
const assumedBy = async (id: string) => (await (await workspace.studio(id)).compile()).assumed.map(({ what }) => what)

test.each([
  ['where something begins', { start: 'ajar' }],
  ['how long it takes', { seconds: 0.9 }],
  ['how it moves', { curve: 'snap' }],
])('a new default for %s changes only the films that left it open', async (_, change) => {
  const before = await keys()
  await usually({ ...APPROVED, ...change, approved: '2026-12-17' })
  const after = await keys()
  expect(after.garden).toEqual(before.garden)
  expect(after.kitchen.pantry).toBe(before.kitchen.pantry)
  expect(after.kitchen.lunch).not.toBe(before.kitchen.lunch)
})

test('and it would notice a film that stopped saying what it wants', async () => {
  await workspace.rewrite('projects/garden/production.json', (film: { shots: { begin?: object }[] }) => {
    const changed = structuredClone(film)
    Reflect.deleteProperty(changed.shots[0]?.begin ?? {}, 'box.open')
    return changed
  })
  const before = await keys()
  await usually({ ...APPROVED, start: 'ajar', approved: '2026-12-17' })
  const after = await keys()
  expect(after.garden.treasure).not.toBe(before.garden.treasure)
  expect(after.garden.rest).toBe(before.garden.rest)
})

test('each film can say which defaults it leans on', async () => {
  expect(await assumedBy('garden')).toEqual([])
  const leans = (await assumedBy('kitchen')).join('\n')
  expect(leans).toContain('hamper.open')
})

test('a default that nobody approved is said in a draft, and refused in a final', async () => {
  await usually({ ...APPROVED, approved: null })
  const [garden, kitchen] = [await workspace.studio('garden'), await workspace.studio('kitchen')]
  const refusal = /leans on defaults that nobody approved[\s\S]*hamper\.open/
  await expect(kitchen.film('final')).rejects.toThrow(refusal)
  expect((await garden.compile()).assumed).toEqual([])
})
