import { execFile } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { packages, ROOT } from '../repository'
import { InventedWorkspace, openFilm } from './support/invented-workspace'

/*
 * Proof 7: working on one film leaves nothing behind for the next. Each film must come out the same
 * as when it is the only one its workspace and its process ever opened.
 */

const run = promisify(execFile)
const OUTPUT_LIMIT_BYTES = 50_000_000

/** Reviews that remember the last film they saw, which is what this proof is for, and where each keeps it. */
const FORGETS_NOTHING: Readonly<Record<string, string>> = {
  memory: 'let films = 0; const count = () => (films += 1)',
  surroundings: 'const count = () => (process.env.FILMS_SEEN = (process.env.FILMS_SEEN ?? "") + "x")',
  disk: `
    import { appendFileSync, readFileSync } from 'node:fs'
    const seen = new URL('./seen.txt', import.meta.url)
    const count = () => { appendFileSync(seen, 'x'); return readFileSync(seen, 'utf8') }`,
}
const reviewWith = (memory: string) =>
  `${memory}\nexport default { id: 'counts', examine: async () => [String(count())] }`

const looks = (await packages()).filter(({ layer }) => layer === 'profiles').map(({ folder }) => folder)
const formats = (await readdir(join(ROOT, 'extensions/formats-social')))
  .filter((name) => name.endsWith('.json') && name !== 'package.json')
  .map((name) => `social/${name.replace('.json', '')}`)

const filmsWith = (reviews: string[]) =>
  ['acorn', 'birch'].map((id, index) => ({
    id,
    reviews,
    profile: looks[index] ?? '',
    format: formats[index] ?? '',
    seconds: 2 + index,
  }))

type Plant = (workspace: InventedWorkspace) => Promise<unknown>

let workspace: InventedWorkspace
beforeEach(async () => {
  workspace = await InventedWorkspace.of(filmsWith([]))
})
afterEach(() => workspace.remove())

/** All that a process needs to start. Anything else might be something a film left behind. */
const { PATH = '', HOME = '', TMPDIR = '' } = process.env

/** In a workspace and a process that never saw another film. Only the path of that workspace may differ. */
async function alone(id: string, plant: Plant = async () => undefined, reviews: string[] = []): Promise<string> {
  const own = await InventedWorkspace.of(filmsWith(reviews).filter((film) => film.id === id))
  try {
    await plant(own)
    const script = join(import.meta.dirname, 'support/open-film.ts')
    const args = ['--import', 'tsx', script, own.where.root, id]
    const options = { cwd: ROOT, maxBuffer: OUTPUT_LIMIT_BYTES, env: { PATH, HOME, TMPDIR } }
    const { stdout } = await run(process.execPath, args, options)
    return stdout.replaceAll(own.where.root, workspace.where.root)
  } finally {
    await own.remove()
  }
}

async function inTurn(ids: readonly string[]): Promise<string[]> {
  const opened: string[] = []
  for (const id of ids) opened.push(await openFilm(workspace.where.root, id))
  return opened
}

test('a film opened after another is the same as one opened alone', async () => {
  const [acorn, birch, acornAgain] = await inTurn(['acorn', 'birch', 'acorn'])
  expect(acorn).not.toBe(birch)
  expect(acornAgain).toBe(await alone('acorn'))
  expect(acorn).toBe(acornAgain)
  expect(birch).toBe(await alone('birch'))
})

test('and both at once', async () => {
  const opened = await Promise.all(['acorn', 'birch'].map((id) => openFilm(workspace.where.root, id)))
  expect(opened).toEqual([await alone('acorn'), await alone('birch')])
})

test.each(Object.entries(FORGETS_NOTHING))('a part that remembers the last film in %s is caught', async (_, memory) => {
  const plant: Plant = (into) => into.plantReview('counts', reviewWith(memory))
  await workspace.remove()
  workspace = await InventedWorkspace.of(filmsWith(['counts']))
  await plant(workspace)
  const [acorn, , acornAgain] = await inTurn(['acorn', 'birch', 'acorn'])
  expect(acorn).toBe(await alone('acorn', plant, ['counts']))
  expect(acornAgain).not.toBe(acorn)
})
