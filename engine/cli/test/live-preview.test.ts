import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Compositor, FilmIngredients, FilmInProgress, Renderer, Standing } from '@wonderframe/core'
import { stagePlanOf } from '@wonderframe/standard'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { LivePreview } from '../src/live-preview'
import { ProjectFolder } from '../src/project-folder'
import { Studio } from '../src/studio'
import { compositor, makeProject, renderer } from './support/stand-ins'

let scratch = ''
beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'wonderframe-preview-'))
})
afterEach(() => rm(scratch, { recursive: true }))

/** Remembers what it drew and measured, by everything in the plan, as a renderer with a cache does. */
class Keeper {
  readonly drawn = new Map<string, Set<number>>()
  readonly measured = new Set<string>()
  /** What it was asked for, in order. */
  readonly log: string[] = []
  /** Set to make drafts wait. */
  draftsWait: Promise<void> | undefined

  get part(): Renderer {
    const plain = renderer()
    return {
      ...plain,
      start: (context) => {
        const session = plain.start(context)
        const survey: typeof session.survey = (drawing, catalogue, options) => {
          this.measured.add(JSON.stringify(drawing))
          return session.survey(drawing, catalogue, options)
        }
        return {
          ...session,
          survey,
          draw: async (drawing, _, quality, frames, stop) => {
            this.log.push(`${stagePlanOf(drawing).id} ${quality}`)
            if (quality === 'draft' && this.draftsWait) {
              await Promise.race([this.draftsWait, new Promise((r) => stop?.addEventListener('abort', r))])
            }
            stop?.throwIfAborted()
            const key = JSON.stringify(drawing)
            this.drawn.set(key, new Set([...(this.drawn.get(key) ?? []), ...frames]))
            return { player: 'frames', files: {}, isKept: true, data: null }
          },
          kept: {
            survey: async (drawing, catalogue) =>
              this.measured.has(JSON.stringify(drawing))
                ? session.survey(drawing, catalogue, { isCalibrated: false })
                : undefined,
            places: async () => undefined,
            pictures: async (drawing, _, frames) => {
              const here = this.drawn.get(JSON.stringify(drawing))
              const before: Standing = this.drawn.size > 0 ? 'old' : 'none'
              const other = here ? 'nearby' : before
              const standing = Array.from({ length: frames }, (_, frame) => (here?.has(frame) ? 'right' : other))
              return { source: { player: 'frames', files: {}, isKept: true, data: null }, standing }
            },
          },
        }
      },
    }
  }
}

/** A window that only remembers what it was shown. */
function watching(prepared: FilmIngredients[] = []) {
  const shown: FilmInProgress[] = []
  const { promise: closed, resolve: close } = Promise.withResolvers<void>()
  const plain = compositor(prepared)
  const part: Compositor = {
    ...plain,
    start: (context) => ({
      ...plain.start(context),
      preview: async (film) => {
        shown.push(film)
        return { closed, show: async (next) => void shown.push(next) }
      },
    }),
  }
  return { shown, close, part, last: () => shown.at(-1) }
}

async function open(keeper: Keeper, window: ReturnType<typeof watching>) {
  const renderers = [{ name: 'any', part: keeper.part }]
  const project = await makeProject(scratch, { renderers, compositor: window.part })
  const folder = new ProjectFolder('tea', scratch)
  const places = { root: scratch, cacheFolder: join(scratch, 'cache'), outputFolder: join(scratch, 'out') }
  const openStudio = () => new Studio(folder, project, places)
  await openStudio().refreshCatalogue()
  return { openStudio, done: () => new LivePreview(folder.path, openStudio).run() }
}

const standings = (film: FilmInProgress | undefined) => [
  ...new Set(film?.shots.flatMap(({ layers }) => layers.flatMap(({ standing }) => standing ?? []))),
]
const WORDS = 'tea/words/en.json'
async function reword(from: string, to: string) {
  const file = join(scratch, WORDS)
  await writeFile(file, (await readFile(file, 'utf8')).replace(from, to))
}

test('a preview opens before anything is drawn, then gets better by itself', async () => {
  const keeper = new Keeper()
  const window = watching()
  const { done } = await open(keeper, window)
  const running = done()
  await vi.waitFor(() => expect(window.shown).not.toHaveLength(0))
  expect(standings(window.shown[0])).toEqual(['none'])
  expect(window.shown[0]?.problems).toEqual([
    'boil was not measured yet, so its labels are missing',
    'wait was not measured yet, so its labels are missing',
  ])
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), { timeout: 5000 })
  expect(window.last()?.problems).toEqual([])
  // macOS may report the files that were written just before, which starts the drawing again.
  expect([...new Set(keeper.log)]).toEqual([
    'boil-stage board',
    'wait-stage board',
    'boil-stage draft',
    'wait-stage draft',
  ])
  window.close()
  await running
})

test('an edit shows at once, and stops drawing what it made useless', async () => {
  const keeper = new Keeper()
  const window = watching()
  const { done } = await open(keeper, window)
  keeper.draftsWait = new Promise(() => {})
  const running = done()
  await vi.waitFor(() => expect(keeper.log).toContain('boil-stage draft'), { timeout: 5000 })
  const before = keeper.log.length
  await reword('Lift the', 'Now gently lift the')
  await vi.waitFor(() => expect(window.last()?.shots[0]?.speech?.text).toBe('Now gently lift the lid.'), {
    timeout: 5000,
  })
  const first = window.shown.find(({ shots }) => shots[0]?.speech?.text.startsWith('Now'))
  expect(standings(first)).toContain('old')
  await vi.waitFor(() => expect(keeper.log.slice(before)).toContain('boil-stage draft'), { timeout: 5000 })
  window.close()
  await running
})

test('a mistake leaves the film as it was, and says what is wrong', async () => {
  const window = watching()
  const { done } = await open(new Keeper(), window)
  const running = done()
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), { timeout: 5000 })
  await reword('"boil"', 'boil"')
  await vi.waitFor(() => expect(window.last()?.problems[0]).toMatch(/before the last edit.*not JSON/), {
    timeout: 5000,
  })
  expect(window.last()?.shots[0]?.speech?.text).toBe('Lift the lid.')
  await reword('boil"', '"boil"')
  await vi.waitFor(() => expect(window.last()?.problems).toEqual([]), { timeout: 5000 })
  window.close()
  await running
})

test('what a preview shows is the film, apart from the pictures', async () => {
  const prepared: FilmIngredients[] = []
  const { openStudio } = await open(new Keeper(), watching(prepared))
  const studio = openStudio()
  await studio.film('draft')
  const { problems, ...preview } = await studio.asItStands(await studio.compileFromKept())
  const words = ({ shots, ...film }: FilmIngredients) => ({
    ...film,
    name: '',
    shots: shots.map((shot) => ({
      ...shot,
      layers: shot.layers.map(({ source, standing, ...layer }) => layer),
    })),
  })
  const [film] = prepared
  expect(problems).toEqual([])
  expect(film && words(preview)).toEqual(film && words(film))
})
