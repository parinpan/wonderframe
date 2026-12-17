import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Studio } from '@wonderframe/cli'
import { type Asset, type Drawing, isDressed, type Quality, type ResourceUse } from '@wonderframe/core'
import { stagePlanOf } from '@wonderframe/standard'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { InventedWorkspace } from './support/invented-workspace'
import { modelFile } from './support/model-file'
import { likeness, readPicture } from './support/picture'
import { TOYBOX, toyboxIn } from './support/toybox'
import { CHEST_MODEL, TOYS_LEVEL } from './support/toys'

/*
 * Proof 3: one film is made by two renderers that share no code, and only one word of it changes. Everything it shows
 * is a model file, so neither has code for any of it. Both are held to the same promises by the same tests, which is
 * what a third would have to pass.
 */

const PLANNED = ['blender', 'flat'] as const
const LAST = 69

const { open: OPENS = [] } = CHEST_MODEL.clips ?? {}
const RIVALS = { open: OPENS, 'coin-up': OPENS }
/** Two lids, so that nobody could tell which one a film means. */
const NAMESAKES = [...CHEST_MODEL.nodes, { name: 'lid' }]

/** How far two renderers may disagree, in pixels. Blender keeps positions in single precision. */
const PIXELS_APART = 1
/** And in how much of a part is covered, because each looks along lines of its own. */
const COVERED_APART = 0.05
/** In decibels. The same thing drawn twice is above 60, so below this its surfaces did change. */
const DRESSED_ALIKE = 50

const workspaces = new Map<string, InventedWorkspace>()
beforeAll(async () => {
  for (const renderer of PLANNED) workspaces.set(renderer, await toyboxIn(renderer))
})
afterAll(async () => {
  for (const workspace of workspaces.values()) await workspace.remove()
})

function studioIn(renderer: string): Promise<Studio> {
  const workspace = workspaces.get(renderer)
  if (!workspace) throw new Error(`nobody made a workspace for ${renderer}`)
  return workspace.studio(TOYBOX)
}

/** The only layer of the film, and whoever draws it. */
async function commissionIn(renderer: string) {
  const [commission] = await (await studioIn(renderer)).everythingDrawn()
  if (!commission) throw new Error('the film has nothing to draw')
  return { session: commission.artist.work.session, drawing: commission.drawing }
}

/** A thing by itself, with each of its surfaces made of what its definition calls it. */
function alone({ id, definition }: Asset['resource']): ResourceUse {
  return { id, options: {}, surfaces: Object.fromEntries(Object.keys(definition.surfaces).map((role) => [role, role])) }
}

describe.each(PLANNED)('%s', (renderer) => {
  test('builds what each definition promises, and measures it', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const board = assetIn(drawing.assets, 'toys/board')
    const { heights = [] } = (await session.inspect?.(board, alone(board.resource), TOYS_LEVEL)) ?? {}
    expect(heights.length).toBeGreaterThan(0)
    for (const height of heights) expect(height).toBeCloseTo(0, 5)
    const chest = assetIn(drawing.assets, 'toys/chest')
    const around = await session.inspect?.(chest, alone(chest.resource), { ...TOYS_LEVEL, width: 1.6 })
    // Its lid is 0.7 high, and beside it there is nothing.
    expect(Math.max(...(around?.heights ?? []).map((height) => height ?? 0))).toBeCloseTo(0.7, 5)
    expect(around?.heights).toContain(null)
  })

  test('refuses a build that is not what its definition says, and names the difference', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const { resource, form } = assetIn(drawing.assets, 'toys/chest')
    const { definition } = resource
    const wrong = {
      parts: { ...definition.parts, hinge: 'It has none' },
      marks: { ...definition.marks, corner: 'Nor this' },
      controls: { open: definition.controls?.open },
      surfaces: { structure: 'The chest', accent: 'The coin' },
    }
    const names = { parts: 'hinge', marks: 'corner', controls: 'coin-up', surfaces: 'timber' }
    for (const [kind, name] of Object.entries(names)) {
      const lying = { ...definition, [kind]: wrong[kind as keyof typeof wrong] } as typeof definition
      const asset = { resource: { ...resource, definition: lying }, form }
      await expect(session.inspect?.(asset, alone(resource), TOYS_LEVEL)).rejects.toThrow(name)
    }
  })

  test.each([
    ['keeps part of itself in another file', { ...CHEST_MODEL, picture: 'skin.png' }, 'other files'],
    [
      'moves one thing with two controls',
      { ...CHEST_MODEL, clips: RIVALS },
      /open and coin-up both|coin-up and open both/,
    ],
    ['calls two things by one promised name', { ...CHEST_MODEL, nodes: NAMESAKES }, 'lid'],
  ])('refuses a model that %s', async (_, model, complaint) => {
    const { session, drawing } = await commissionIn(renderer)
    const { resource, form } = assetIn(drawing.assets, 'toys/chest')
    const folder = await mkdtemp(join(resource.folder, 'bad-'))
    await writeFile(join(folder, 'chest.glb'), modelFile(model))
    const asset = { resource: { ...resource, folder }, form }
    await expect(session.inspect?.(asset, alone(resource), TOYS_LEVEL)).rejects.toThrow(complaint)
    await rm(folder, { recursive: true })
  })

  test('refuses a choice about a model, which is always the same', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const { resource, form } = assetIn(drawing.assets, 'toys/chest')
    const definition = { ...resource.definition, options: { size: { values: ['small'] } } }
    const use = { ...alone(resource), options: { size: 'small' } }
    const asked = session.inspect?.({ resource: { ...resource, definition }, form }, use, TOYS_LEVEL)
    await expect(asked).rejects.toThrow('size')
  })

  test('puts things where a film says', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const { tracks = {} } = (await session.places?.(drawing, ['chest.coin', 'small.body', 'stage.top'])) ?? {}
    const [coin = [], small = [], board = []] = [tracks['chest.coin'], tracks['small.body'], tracks['stage.top']]
    expect(board.every((place) => apart(place, [0, 0, -0.1]) < 1e-5)).toBe(true)
    // It rises by 0.8 when its control goes from 0 to 1, and further when its control does.
    const lift = stagePlanOf(drawing).controls.chest?.['coin-up'] ?? []
    expect(Math.max(...lift)).toBeGreaterThan(1.1)
    expect(coin).toHaveLength(lift.length)
    for (const [key, share] of lift.entries()) expect(apart(coin[key], [0, 0, 0.5 + 0.8 * share])).toBeLessThan(1e-5)
    // On the handle, which is 0.7 high, a tenth to the right, and its body is 0.6 tall before it is made small.
    expect(apart(small[0], [0.1, 0, 0.7 + 0.3 * 0.3])).toBeLessThan(1e-5)
    // Then the lid carries it back over the hinge, so it is higher and further away.
    expect(small.at(-1)?.[2]).toBeGreaterThan(1)
    expect(small.at(-1)?.[1]).toBeGreaterThan(0.3)
  })

  test('sees one thing from another, turned and sized as that was put', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const wanted = ['stall.chest.coin from stall', 'chest.coin from small']
    const { tracks = {} } = (await session.places?.(drawing, wanted)) ?? {}
    const [fromStall = [], fromSmall = []] = wanted.map((each) => tracks[each])
    expect(apart(fromStall[0], [0, 0, 0.5 + 0.5 * 0.5])).toBeLessThan(1e-5)
    // It is 0.1 right of the coin and 0.2 above, turned by 30 degrees, and 0.3 as large.
    const [across, along] = [(-0.1 * Math.sqrt(3)) / 2, 0.1 / 2]
    expect(apart(fromSmall[0], [across / 0.3, along / 0.3, -0.2 / 0.3])).toBeLessThan(1e-5)
  })

  test('puts together what contains others, however it is dressed', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const { cast } = stagePlanOf(drawing)
    expect(Object.keys(cast)).toEqual(['stage', 'chest', 'small', 'stall', 'stall.chest', 'stall.step'])
    const { tracks = {} } = (await session.places?.(drawing, ['stall.chest.coin', 'stall.step.top'])) ?? {}
    const [coin = [], step = []] = [tracks['stall.chest.coin'], tracks['stall.step.top']]
    // On the shelf, half as large: its coin is 0.5 up in the chest, and rises by 0.8.
    expect(apart(coin[0], [-1.2, 0.6, 0.5 + 0.5 * 0.5])).toBeLessThan(1e-5)
    expect(apart(coin.at(-1), [-1.2, 0.6, 0.5 + 0.5 * 1.3])).toBeLessThan(1e-5)
    expect(apart(step[0], [-1.2, 0.1, 0.02 - 0.1 * 0.1])).toBeLessThan(1e-5)

    const plain = structuredClone(drawing.plan) as { cast: Record<string, { surfaces: Record<string, string> }> }
    plain.cast['stall.chest'] = { ...cast['stall.chest'], surfaces: cast.chest?.surfaces ?? {} }
    const drawn = async (each: Drawing) => {
      const [file = ''] = Object.values((await session.draw(each, 'draft', [0])).files)
      return readPicture(file)
    }
    expect(likeness(await drawn(drawing), await drawn({ ...drawing, plan: plain }))).toBeLessThan(DRESSED_ALIKE)
  })

  test('frames a subject as the look says, and knows what is hidden', async () => {
    const { session, drawing } = await commissionIn(renderer)
    const { parts, hidden } = await session.survey(drawing, { isCalibrated: false })
    const [left = 0, , right = 0] = parts['chest.whole']?.[0] ?? []
    const { pictureArea: area } = stagePlanOf(drawing)
    expect((left + right) / 2).toBeCloseTo(area.left + area.width / 2, 0)
    expect((right - left) / area.width).toBeCloseTo(0.8, 2)
    expect(parts['chest.whole']).toHaveLength(LAST + 1)
    const coin = new Map(hidden['chest.coin'])
    expect(coin.get(0)).toBe(1)
    expect(coin.get(LAST)).toBeLessThan(0.5)
  })

  test.each<Quality>(['board', 'draft'])('draws the frames it is asked for, once, at %s quality', async (quality) => {
    const { session, drawing } = await commissionIn(renderer)
    const first = Object.values((await session.draw(drawing, quality, [7, 3])).files)
    expect(first).toHaveLength(2)
    const times = await Promise.all(first.map(async (file) => (await stat(file)).mtimeMs))
    const again = Object.values((await session.draw(drawing, quality, [3, 7, 11])).files)
    expect(again).toHaveLength(3)
    expect(await Promise.all(first.map(async (file) => (await stat(file)).mtimeMs))).toEqual(times)
  })

  test('says what a look does not have, before anything is drawn', async () => {
    const { session, drawing } = await commissionIn(renderer)
    expect(session.lacks?.(drawing)).toEqual([])
    const plan = structuredClone(drawing.plan) as { cast: { chest: { surfaces: Record<string, string> } } }
    plan.cast.chest.surfaces.timber = 'moonbeam'
    expect(session.lacks?.({ ...drawing, plan }).join()).toContain('moonbeam')
  })

  test('stops when it is told to', async () => {
    const { session, drawing } = await commissionIn(renderer)
    await expect(session.draw(drawing, 'draft', [20], AbortSignal.abort())).rejects.toThrow()
  })
})

test('a resource that claims to mean something, and does not, is refused by both', async () => {
  for (const renderer of PLANNED) {
    const liar = await toyboxIn(renderer)
    try {
      await liar.rewrite('profiles/daylight/profile.json', (profile: object) => ({
        ...profile,
        bindings: { 'toys/level': 'toys/chest' },
      }))
      const chest = 'extensions/pack-toys/resources/chest/resource.json'
      await liar.rewrite(chest, (definition: object) => ({ ...definition, fits: ['toys/level'] }))
      await liar.rewrite('projects/toybox/production.json', ({ shots: [shot] }: { shots: [{ begin: object }] }) => ({
        id: TOYBOX,
        shots: [{ ...shot, begin: { ...shot.begin, 'stage.open': 'shut', 'stage.coin-up': 'down' } }],
      }))
      const studio = await liar.studio(TOYBOX)
      await expect(studio.survey()).rejects.toThrow(/toys\/chest.*level/)
    } finally {
      await liar.remove()
    }
  }
})

test('one film, one word apart: the same plans, and the same things in the same places', async () => {
  const [inBlender, inFlat] = await Promise.all(PLANNED.map(studioIn))
  if (!(inBlender && inFlat)) throw new Error('a film is missing')
  expect(await inFlat.compile()).toEqual(await inBlender.compile())

  const seen = await Promise.all([inBlender, inFlat].map(async (studio) => (await studio.survey()).surveys[0]))
  const [one, other] = seen
  if (!(one && other)) throw new Error('a survey is missing')
  expect(Object.keys(other.parts)).toEqual(Object.keys(one.parts))
  for (const [part, boxes] of Object.entries(one.parts)) {
    for (const [frame, box] of boxes.entries()) {
      expect(apart(box, other.parts[part]?.[frame]), `${part} on frame ${frame}`).toBeLessThan(PIXELS_APART)
    }
  }
  for (const [part, shares] of Object.entries(one.hidden)) {
    const others = new Map(other.hidden[part])
    for (const [frame, share] of shares) {
      expect(Math.abs(share - (others.get(frame) ?? 9)), `${part} on frame ${frame}`).toBeLessThan(COVERED_APART)
    }
  }
})

test('and both become a film through the same compositor', async () => {
  const films = await Promise.all(PLANNED.map(async (renderer) => (await studioIn(renderer)).film('draft')))
  expect((await Promise.all(films.map((file) => stat(file)))).every(({ size }) => size > 10_000)).toBe(true)
  const stills = await Promise.all(
    PLANNED.map(async (renderer) => (await studioIn(renderer)).stills([0, LAST], 'draft')),
  )
  const [[one = '', later = ''] = [], [other = ''] = []] = stills
  // Different looks of one thing, and neither is empty.
  expect(likeness(await readPicture(one), await readPicture(other))).toBeLessThan(40)
  expect(likeness(await readPicture(one), await readPicture(later))).toBeLessThan(40)
})

test('nobody wrote code for what it shows', async () => {
  const folder = join(workspaces.get('flat')?.where.extensions ?? '', 'pack-toys')
  const files = await readdir(folder, { recursive: true, withFileTypes: true })
  const names = files.filter((entry) => entry.isFile()).map(({ name }) => name)
  expect(names.filter((name) => !/\.(json|glb)$/.test(name))).toEqual([])
  const choices = await Promise.all(
    PLANNED.map((renderer) =>
      readFile(join(workspaces.get(renderer)?.where.projects ?? '', 'toybox/project.json'), 'utf8'),
    ),
  )
  expect(choices[0]?.replace('"blender"', '"flat"')).toBe(choices[1])
})

function assetIn(assets: Readonly<Record<string, Asset>>, id: string): Asset {
  const asset = assets[id]
  if (!asset || isDressed(asset.resource)) throw new Error(`the film has no shape called ${id}`)
  return asset
}

function apart(one: readonly number[] | null | undefined, other: readonly number[] | null | undefined): number {
  if (!one || !other) return one === other ? 0 : Number.POSITIVE_INFINITY
  return Math.max(...one.map((value, index) => Math.abs(value - (other[index] ?? Number.POSITIVE_INFINITY))))
}
