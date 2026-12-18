import { execFile } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import {
  type DrawPreviews,
  Gallery,
  Installed,
  type Preview,
  ProjectFolder,
  showingFor,
  workspace,
} from '@wonderframe/cli'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { z } from 'zod'
import { exists, livingProjects, packages, profileFilms } from '../repository'
import { FEW, libraryOf, MANY, MEASURED, productionOf } from './support/generated-library'
import type { InventedWorkspace } from './support/invented-workspace'

/*
 * Proof 14: nothing has become slower than the migration may make it, and every objective of docs/performance.md that
 * can be measured has a value. One that is missed is said out loud. Once the owner confirms an objective, missing it
 * fails here: until then `isConfirmed` stays false, and nobody else may change that.
 */

const run = promisify(execFile)
const TIMES = 7
/** The safeguards that last as long as the migration: against the accepted baseline of each film. */
const [SLOWER, HEAVIER] = [1.15, 1.5]
/** Reading everything that is installed costs more than this, so this fails whatever the owner decides about 1.1. */
const GROWS_WITH_THE_LIBRARY = 1.15

interface Objective {
  readonly name: string
  readonly most: number
  readonly unit: string
  readonly isConfirmed: boolean
}
const found: (Objective & { readonly value: number })[] = []
function note(name: string, value: number, most: number, unit: string): void {
  const objective = { name, value, most, unit, isConfirmed: false }
  found.push(objective)
  expect(Number.isFinite(value), name).toBe(true)
  if (objective.isConfirmed) expect(value, name).toBeLessThanOrEqual(most)
}
afterAll(() => {
  console.table(
    found.map(({ name, value, most, unit }) => ({
      objective: name,
      value: Number(value.toFixed(2)),
      most,
      unit,
      met: value <= most ? 'yes' : 'MISSED',
    })),
  )
})

/** A mistake: to check one film, it reads what everybody in the workspace has. */
const NOSY = `
  import { readdirSync, readFileSync } from 'node:fs'
  import { join } from 'node:path'
  const everything = join(import.meta.dirname, '..')
  export default {
    id: 'nosy',
    async examine() {
      for (const file of readdirSync(everything, { recursive: true }))
        if (file.endsWith('resource.json')) JSON.parse(readFileSync(join(everything, file), 'utf8'))
      return []
    },
  }`

/** Below this, a gallery with nothing to draw keeps one's train of thought. */
const GALLERY_SECONDS = 2
const GALLERY = 'gallery'
const STAGING = ['framing=near', 'light=interior']

const median = (values: readonly number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

/** Seconds that a whole command takes, as a person would run it. */
async function secondsOf({ where }: InventedWorkspace, ...command: string[]): Promise<number> {
  const began = performance.now()
  await run(process.execPath, ['--import', 'tsx', join(where.engine, 'cli/src/cli.ts'), ...command], {
    cwd: where.root,
    maxBuffer: 100_000_000,
  })
  return (performance.now() - began) / 1000
}

describe('a library that grew', () => {
  let [few, many]: InventedWorkspace[] = []
  beforeAll(async () => {
    few = await libraryOf(FEW, 3)
    many = await libraryOf(MANY, 3)
  })
  afterAll(() => Promise.all([few?.remove(), many?.remove()]))

  /** The middle times in both, taken in turn, so that whatever else this computer does slows both alike. */
  async function timesOf(...command: string[]): Promise<{ readonly small: number; readonly large: number }> {
    if (!(few && many)) throw new Error('nothing was generated')
    const times: { few: number[]; many: number[] } = { few: [], many: [] }
    // The first of each only warms up.
    for (let time = 0; time <= TIMES; time += 1) {
      const pair = [await secondsOf(few, ...command), await secondsOf(many, ...command)] as const
      if (time > 0) {
        times.few.push(pair[0])
        times.many.push(pair[1])
      }
    }
    return { small: median(times.few), large: median(times.many) }
  }

  test.each([
    ['check', ['check', MEASURED]],
    ['resources', ['resources', MEASURED, 'thing-7']],
  ])('wf %s costs one film no more', async (name, command) => {
    const { small, large } = await timesOf(...command)
    expect(large / small).toBeLessThan(GROWS_WITH_THE_LIBRARY)
    note(`wf ${name}, ${MANY.films} films and 5,000 things against 1 and 10`, large / small, 1.1, 'times')
    note(`wf ${name} in the large library`, large, 1, 's')
  })

  test('and one that looks at everything is caught', async () => {
    if (!(few && many)) throw new Error('nothing was generated')
    for (const workspace of [few, many]) {
      await workspace.plantReview('nosy', NOSY)
      await workspace.rewrite(`projects/${MEASURED}/project.json`, (it: object) => ({ ...it, reviews: ['nosy'] }))
    }
    const { small, large } = await timesOf('check', MEASURED)
    for (const workspace of [few, many]) {
      await workspace.rewrite(`projects/${MEASURED}/project.json`, (it: object) => ({ ...it, reviews: [] }))
    }
    expect(large / small).toBeGreaterThan(GROWS_WITH_THE_LIBRARY)
  })

  test('a gallery of every thing draws nothing when nothing changed, and only what changed when one did', async () => {
    if (!many) throw new Error('nothing was generated')
    const { where } = many
    const packs = Array.from({ length: MANY.otherPacks + 1 }, (_, pack) => `lot-${pack}`)
    await many.plant(`projects/${GALLERY}`, {
      'production.json': productionOf(GALLERY, 1),
      'words/en.json': { line: 'Here it {now}is.' },
      // Two that are made from a thing in a pack, so that changing it must draw them too.
      'resources/shelf/resource.json': {
        summary: 'A shelf with a thing on it',
        licence: 'invented',
        parts: { whole: 'All of it' },
        marks: { top: 'Where things stand' },
        surfaces: { structure: 'All of it' },
        contains: { held: { id: 'lot-0/thing-0', on: 'top' } },
        forms: { blender: './shelf.py' },
      },
      'resources/shelf/shelf.py': '"""Declared and never built."""\n',
      'resources/painted/resource.json': { summary: 'A thing, painted', licence: 'invented', from: 'lot-0/thing-0' },
    })
    const choices = JSON.parse(await readFile(join(where.projects, MEASURED, 'project.json'), 'utf8'))
    await writeFile(join(where.projects, GALLERY, 'project.json'), JSON.stringify({ ...choices, id: GALLERY, packs }))

    const folder = new ProjectFolder(GALLERY, where.projects)
    const project = await new Installed(where).open(folder)
    const places = { root: where.root, cacheFolder: where.cacheOf(GALLERY) }
    const showing = await showingFor(project, { framing: 'near', light: 'interior' })
    const gallery = () => Gallery.at(places, project, folder, showing)
    const pictures = join(where.root, 'drawn')
    await mkdir(pictures)
    const asked: Preview[][] = []
    // Nothing here can be drawn in Blender, and what is measured is everything but the drawing.
    const draw: DrawPreviews = async (previews) => {
      asked.push([...previews])
      const made = previews.map(async ({ id }) => {
        await writeFile(join(pictures, `${id}.png`), id)
        return [id, { file: join(pictures, `${id}.png`), problems: [] }] as const
      })
      return new Map(await Promise.all(made))
    }
    const every = MANY.inItsPack + MANY.otherPacks * MANY.inEachOther + 2
    expect(every).toBe(5002)
    expect(await gallery().update([], draw)).toMatchObject({ drawn: every, failed: 0 })

    const command = [join(where.engine, 'cli/src/cli.ts'), 'gallery', GALLERY, ...STAGING]
    const times: number[] = []
    for (let time = 0; time <= TIMES; time += 1) {
      const began = performance.now()
      const { stdout } = await run(process.execPath, ['--import', 'tsx', ...command], { cwd: where.root })
      if (time > 0) times.push((performance.now() - began) / 1000)
      expect(stdout).toContain(`0 drawn, ${every} unchanged, 0 could not be drawn`)
    }
    note('wf gallery of 5,000 things, nothing changed', median(times), GALLERY_SECONDS, 's')
    expect(median(times)).toBeLessThan(GALLERY_SECONDS)

    await writeFile(join(where.extensions, 'pack-lot-0/resources/thing-0/thing.py'), '"""Changed."""\n')
    expect(await gallery().update([], draw)).toMatchObject({ drawn: 3, unchanged: every - 3 })
    const redrawn = asked.at(-1)?.map(({ resource }) => resource)
    expect(redrawn?.toSorted()).toEqual([`${GALLERY}/painted`, `${GALLERY}/shelf`, 'lot-0/thing-0'])
  })

  test('checking grows no faster than the film', async () => {
    if (!few) throw new Error('nothing was generated')
    const file = join(few.where.projects, MEASURED, 'production.json')
    const secondsWith = async (shots: number) => {
      await writeFile(file, JSON.stringify({ ...productionOf(MEASURED, shots), maximumSeconds: 600 }))
      const times: number[] = []
      for (let time = 0; time < 3; time += 1) times.push(await secondsOf(few as InventedWorkspace, 'check', MEASURED))
      return median(times)
    }
    const [one, ten, hundred] = [await secondsWith(1), await secondsWith(10), await secondsWith(100)]
    // Starting costs the same however long a film is, so it is left out: what is compared is each shot's own cost.
    note('wf check, each of 100 shots against each of 10', (hundred - ten) / 90 / ((ten - one) / 9), 1.2, 'times')
    note('wf check, 100 shots', hundred, 1, 's')
  })
})

const CostSchema = z.looseObject({ frame: z.number(), peakMemoryGb: z.number() })
const EnduranceSchema = z.looseObject({ frames: z.number(), memoryGb: z.array(z.tuple([z.number(), z.number()])) })
const EntrySchema = z.looseObject({
  measured: z.array(
    z.looseObject({
      shot: z.string(),
      quality: z.string(),
      cost: CostSchema.optional(),
      endurance: EnduranceSchema.optional(),
    }),
  ),
})
const BaselineSchema = z.record(z.string(), z.looseObject({ seconds: z.number(), peakMemoryGb: z.number() }))

type Cost = z.infer<typeof CostSchema>

function worsened(before: z.infer<typeof BaselineSchema>[string], { frame, peakMemoryGb }: Cost): string[] {
  return [
    ...(frame > before.seconds * SLOWER ? [`${frame} s a frame, was ${before.seconds}`] : []),
    ...(peakMemoryGb > before.peakMemoryGb * HEAVIER ? [`${peakMemoryGb} GB, was ${before.peakMemoryGb}`] : []),
  ]
}

test('a film that became slower, or heavier, is caught', () => {
  const before = { seconds: 6, peakMemoryGb: 2 }
  expect(worsened(before, { frame: 6.8, peakMemoryGb: 2.9 })).toEqual([])
  expect(worsened(before, { frame: 7, peakMemoryGb: 2 })).toHaveLength(1)
  expect(worsened(before, { frame: 6, peakMemoryGb: 3.1 })).toHaveLength(1)
})

function benchmarksOf(id: string): string {
  const { folder, name } = workspace.shelfOf(id)
  return join(folder, name, 'benchmarks')
}

/** What `wf bench` kept beside each film. It is measured by hand, plugged in, because it takes minutes of quiet. */
describe('each film in production', async () => {
  const all = await packages()
  const films = [...(await livingProjects(all)), ...(await profileFilms(all))]
  const measured: string[] = []
  for (const id of films) if (await exists(join(benchmarksOf(id), 'history.jsonl'))) measured.push(id)

  test('was measured', () => expect(measured).toEqual(films))

  test.each(measured)('%s is as fast as it was, and has a value for each objective', async (id) => {
    const folder = benchmarksOf(id)
    const lines = (await readFile(join(folder, 'history.jsonl'), 'utf8')).trim().split('\n')
    const history = lines.map((line) => EntrySchema.parse(JSON.parse(line))).flatMap((entry) => entry.measured)
    const baseline = BaselineSchema.parse(JSON.parse(await readFile(join(folder, 'baseline.json'), 'utf8')))
    const slowest = { draft: 0, final: 0 }
    let heaviest = 0
    for (const [name, before] of Object.entries(baseline)) {
      const [, shot, quality = ''] = name.split('/')
      const latest = history.findLast((each) => each.shot === shot && each.quality === quality && each.cost)?.cost
      if (!latest) throw new Error(`${name} has a baseline and no measurement`)
      expect(worsened(before, latest), name).toEqual([])
      if (quality === 'draft' || quality === 'final') slowest[quality] = Math.max(slowest[quality], latest.frame)
      heaviest = Math.max(heaviest, latest.peakMemoryGb)
    }
    note(`${id}: a final frame`, slowest.final, 10, 's')
    note(`${id}: a draft of ten seconds`, (slowest.draft * 300) / 60, 3, 'min')
    note(`${id}: memory at its peak`, heaviest, 8, 'GB')
    const { memoryGb = [] } = history.findLast(({ endurance }) => endurance)?.endurance ?? {}
    // The first frame loads what every later one uses, so growth is counted from after it.
    const [, settled, ...later] = memoryGb.map(([, gigabytes]) => gigabytes)
    note(
      `${id}: memory after 300 frames against 50`,
      (later.at(-1) ?? Number.NaN) / (settled ?? Number.NaN),
      1.1,
      'times',
    )
  })
})
