import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { packages } from '../repository'
import { InventedWorkspace, openFilm } from './support/invented-workspace'

/*
 * Proof 6: two unrelated profiles in one workspace and one process give what each gives when the other does not
 * exist. Proof 7 does the same for films.
 */

const [one = '', other = ''] = (await packages())
  .filter(({ layer }) => layer === 'profiles')
  .map(({ folder }) => folder)

const filmIn = (profile: string) => ({ id: 'acorn', profile, format: 'social/vertical', reviews: [], seconds: 2 })

const workspaces: InventedWorkspace[] = []
beforeEach(() => {
  workspaces.length = 0
})
afterEach(() => Promise.all(workspaces.map((workspace) => workspace.remove())))

type Plant = (workspace: InventedWorkspace) => Promise<void>

/** The same film in each of these looks, opened one after another in this process. No other look is there at all. */
async function openedIn(looks: readonly string[], plant?: Plant): Promise<Map<string, string>> {
  const workspace = await InventedWorkspace.of([filmIn(looks[0] ?? '')])
  workspaces.push(workspace)
  await plant?.(workspace)
  for (const absent of [one, other].filter((look) => !looks.includes(look))) {
    await rm(join(workspace.where.profiles, absent), { recursive: true })
  }
  const opened = new Map<string, string>()
  for (const profile of looks) {
    await workspace.rewrite('projects/acorn/project.json', (choices: object) => ({ ...choices, profile }))
    opened.set(profile, (await openFilm(workspace.where.root, 'acorn')).replaceAll(workspace.where.root, ''))
  }
  return opened
}

test('each look is the same beside another as without it', async () => {
  expect(one && other && one !== other).toBeTruthy()
  const together = await openedIn([one, other])
  const reversed = await openedIn([other, one])
  const [first, second] = [await openedIn([one]), await openedIn([other])]
  expect(together.get(one)).not.toBe(together.get(other))
  for (const opened of [together, reversed]) {
    expect(opened.get(one)).toBe(first.get(one))
    expect(opened.get(other)).toBe(second.get(other))
  }
})

/** A behaviour that keeps the pace of whichever look used it first. Asked twice for one look, it says the same. */
const KEEPS_FIRST = `
  import { ControlSchema, defineVerb } from '@wonderframe/core'
  import { z } from 'zod'
  export default defineVerb({
    data: z.strictObject({ target: ControlSchema }),
    play({ target }, score) {
      globalThis.firstPace ??= score.pacing.leadSeconds
      const { firstPace } = globalThis
      score.control(target).layer(() => firstPace)
    },
  })`

test('and something that remembers the look before is caught', async () => {
  const plant: Plant = async (workspace) => {
    await workspace.plantPack('memory', { verbs: { keep: './keep.ts' } }, { 'keep.ts': KEEPS_FIRST })
    await workspace.rewrite('projects/acorn/project.json', (choices: object) => ({ ...choices, packs: ['memory'] }))
    await workspace.rewrite('projects/acorn/production.json', ({ shots: [shot] }: { shots: [object] }) => ({
      id: 'acorn',
      shots: [{ ...shot, beats: [{ cue: 'up', actions: [{ verb: 'memory/keep', target: 'ball.spin' }] }] }],
    }))
  }
  const together = await openedIn([one, other], plant)
  Reflect.deleteProperty(globalThis, 'firstPace')
  const alone = await openedIn([other], plant)
  Reflect.deleteProperty(globalThis, 'firstPace')
  expect(together.get(other)).not.toBe(alone.get(other))
})
