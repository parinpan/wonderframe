import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type {
  Compositor,
  FilmIngredients,
  FilmInProgress,
  KeptWork,
  Renderer,
  RenderSession,
  Review,
  Standing,
} from '@wonderframe/core'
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
  /** Set to make it fail. */
  trouble = ''
  /** How many measurements go on now, and whether they ever end by themselves. */
  measuring = 0
  neverMeasures = false
  /** How many pictures are drawn now. */
  drawing = 0
  /** How long it takes to find what was drawn before. */
  findingMs = 0
  canSayWhatItKeeps = true

  private async measure(stop: AbortSignal | undefined): Promise<void> {
    this.measuring += 1
    await new Promise((resolve) => stop?.addEventListener('abort', resolve))
    this.measuring -= 1
    stop?.throwIfAborted()
  }

  get part(): Renderer {
    const plain = renderer()
    return {
      ...plain,
      start: (context) => {
        const session = plain.start(context)
        const survey: typeof session.survey = async (drawing, catalogue, options) => {
          if (this.neverMeasures) await this.measure(options.stop)
          this.measured.add(JSON.stringify(drawing))
          return session.survey(drawing, catalogue, options)
        }
        return {
          ...session,
          survey,
          draw: async (drawing, _, quality, frames, stop) => {
            this.log.push(`${stagePlanOf(drawing).id} ${quality}`)
            if (this.trouble) throw new Error(this.trouble)
            if (quality === 'draft' && this.draftsWait) {
              this.drawing += 1
              await Promise.race([this.draftsWait, new Promise((r) => stop?.addEventListener('abort', r))])
              this.drawing -= 1
            }
            stop?.throwIfAborted()
            const key = JSON.stringify(drawing)
            this.drawn.set(key, new Set([...(this.drawn.get(key) ?? []), ...frames]))
            return { player: 'frames', files: { drawn: quality }, isKept: true, data: null }
          },
          ...(this.canSayWhatItKeeps && { kept: this.kept(session) }),
        }
      },
    }
  }

  private kept(session: RenderSession): KeptWork {
    return {
      survey: async (drawing, catalogue) =>
        this.measured.has(JSON.stringify(drawing))
          ? session.survey(drawing, catalogue, { isCalibrated: false })
          : undefined,
      places: async () => undefined,
      pictures: async (drawing, _, frames) => {
        await pause(this.findingMs)
        const here = this.drawn.get(JSON.stringify(drawing))
        const before: Standing = this.drawn.size > 0 ? 'old' : 'none'
        const other = here ? 'nearby' : before
        const standing = Array.from({ length: frames }, (_, frame) => (here?.has(frame) ? 'right' : other))
        return { source: { player: 'frames', files: {}, isKept: true, data: null }, standing }
      },
    }
  }
}

type Show = (film: FilmInProgress) => Promise<void>

/** A window that only remembers what it was shown. */
function watching(prepared: FilmIngredients[] = [], meanwhile: Show = async () => undefined) {
  const shown: FilmInProgress[] = []
  const { promise: closed, resolve: close } = Promise.withResolvers<void>()
  const plain = compositor(prepared)
  const part: Compositor = {
    ...plain,
    start: (context) => ({
      ...plain.start(context),
      preview: async (film) => {
        shown.push(film)
        return {
          closed,
          show: async (next) => {
            await meanwhile(next)
            shown.push(next)
          },
          tell: async (problems) => {
            const last = shown.at(-1)
            if (last) shown.push({ ...last, problems })
          },
        }
      },
    }),
  }
  return { shown, close, part, last: () => shown.at(-1) }
}

async function open(keeper: Keeper, window: ReturnType<typeof watching>, reviews: readonly Review[] = []) {
  const renderers = [{ name: 'any', part: keeper.part }]
  const project = await makeProject(scratch, { renderers, compositor: window.part, reviews })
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
const WAIT = { timeout: 8000 }
// Each of these follows a film through several refreshes, a second apart.
vi.setConfig({ testTimeout: 30_000 })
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
  expect(window.shown[0]?.problems).toEqual(['boil, wait: not measured yet, so labels are missing'])
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), { timeout: 5000 })
  expect(window.last()?.problems).toEqual([])
  // macOS may report the files that were written just before, which starts the drawing again.
  expect([...new Set(keeper.log)]).toEqual([
    'boil.stage board',
    'wait.stage board',
    'boil.stage draft',
    'wait.stage draft',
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
  await vi.waitFor(() => expect(keeper.log).toContain('boil.stage draft'), { timeout: 5000 })
  const before = keeper.log.length
  await reword('Lift the', 'Now gently lift the')
  await vi.waitFor(() => expect(window.last()?.shots[0]?.speech?.text).toBe('Now gently lift the lid.'), {
    timeout: 5000,
  })
  const first = window.shown.find(({ shots }) => shots[0]?.speech?.text.startsWith('Now'))
  expect(standings(first)).toContain('old')
  await vi.waitFor(() => expect(keeper.log.slice(before)).toContain('boil.stage draft'), { timeout: 5000 })
  expect(keeper.drawing).toBe(1)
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

test('an older version that is slow to show never replaces a newer one', async () => {
  let isSlow = true
  const window = watching([], async ({ shots }) => {
    const said = shots[0]?.speech?.text
    if (isSlow && said === 'First lift the lid.') await pause(1000)
  })
  const { done } = await open(new Keeper(), window)
  const running = done()
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), WAIT)
  const before = window.shown.length
  await reword('Lift the', 'First lift the')
  await pause(400)
  await reword('First lift the', 'Second lift the')
  await vi.waitFor(() => expect(window.last()?.shots[0]?.speech?.text).toBe('Second lift the lid.'), WAIT)
  isSlow = false
  await pause(1200)
  const said = window.shown.slice(before).map(({ shots }) => shots[0]?.speech?.text)
  expect(said.slice(said.indexOf('Second lift the lid.'))).not.toContain('First lift the lid.')
  window.close()
  await running
})

test('an edit that took long to work out is dropped once there is a newer one', async () => {
  const keeper = new Keeper()
  const window = watching()
  const { done } = await open(keeper, window)
  const running = done()
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), WAIT)
  keeper.findingMs = 700
  await reword('Lift the', 'First lift the')
  await pause(400)
  keeper.findingMs = 0
  await reword('First lift the', 'Second lift the')
  await vi.waitFor(() => expect(window.last()?.shots[0]?.speech?.text).toBe('Second lift the lid.'), WAIT)
  await pause(1500)
  expect(window.shown.map(({ shots }) => shots[0]?.speech?.text)).not.toContain('First lift the lid.')
  window.close()
  await running
})

test('a file that is saved in two steps is read once, when it is whole', async () => {
  const window = watching()
  const { done } = await open(new Keeper(), window)
  const running = done()
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), WAIT)
  const whole = (await readFile(join(scratch, WORDS), 'utf8')).replace('Lift the', 'Now lift the')
  for (let time = 0; time < 5; time++) {
    await writeFile(join(scratch, WORDS), whole.slice(0, 20))
    await pause(30)
    await writeFile(join(scratch, WORDS), whole)
    await pause(30)
  }
  await vi.waitFor(() => expect(window.last()?.shots[0]?.speech?.text).toBe('Now lift the lid.'), WAIT)
  expect(window.shown.flatMap(({ problems }) => problems).join()).not.toContain('not JSON')
  window.close()
  await running
})

test('what something follows is measured before the rest is drawn', async () => {
  const window = watching()
  const { openStudio, done } = await open(new Keeper(), window)
  const studio = openStudio()
  const cut = await studio.compileFromKept()
  const wanted = { stage: { targets: ['kettle.lid'], firstKey: -1 } }
  const waiting = { ...cut, shots: cut.shots.map((shot) => ({ ...shot, wanted })) }
  const kept = vi.spyOn(Studio.prototype, 'compileFromKept').mockResolvedValue(waiting)
  const compiled = vi.spyOn(Studio.prototype, 'compile').mockResolvedValue(cut)
  const improved = vi.spyOn(Studio.prototype, 'improve')
  const running = done()
  await vi.waitFor(() => expect(improved).toHaveBeenCalled(), WAIT)
  expect(compiled.mock.calls[0]?.[0]).toBeInstanceOf(AbortSignal)
  expect(improved.mock.calls[0]?.[0]).toBe(cut)
  window.close()
  await running
  for (const spy of [kept, compiled, improved]) spy.mockRestore()
})

test('an edit, and closing the window, stop what is being measured', async () => {
  const keeper = new Keeper()
  keeper.neverMeasures = true
  const window = watching()
  const { done } = await open(keeper, window)
  const running = done()
  for (const [from, to] of [
    ['Lift', 'Raise'],
    ['Raise', 'Pull'],
    ['Pull', 'Take'],
  ] as const) {
    await vi.waitFor(() => expect(keeper.measuring).toBe(2), WAIT)
    await reword(from, to)
    await vi.waitFor(() => expect(window.last()?.shots[0]?.speech?.text).toContain(to), WAIT)
  }
  await vi.waitFor(() => expect(keeper.measuring).toBe(2), WAIT)
  window.close()
  await running
  await vi.waitFor(() => expect(keeper.measuring).toBe(0), WAIT)
})

test('when drawing fails, the film is as edited, and only that is said, beside what else is wrong', async () => {
  const keeper = new Keeper()
  keeper.trouble = 'The brush broke\na page of details'
  const window = watching()
  const { done } = await open(keeper, window, [{ id: 'strict', examine: async () => ['too quiet'] }])
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const running = done()
  await vi.waitFor(() => expect(window.last()?.problems[0]).toMatch(/^Not everything.*The brush broke$/), WAIT)
  expect(window.last()?.problems.join()).not.toContain('before the last edit')
  expect(window.last()?.problems.slice(1)).toEqual(['too quiet'])
  expect(said.mock.calls.flat().join()).toContain('a page of details')
  window.close()
  await running
  said.mockRestore()
})

test('a window that fails once is shown the film again', async () => {
  let failures = 0
  const window = watching([], async (film) => {
    if (standings(film).includes('right') && failures++ < 2) throw new Error('the glass is dirty')
  })
  const { done } = await open(new Keeper(), window)
  const running = done()
  await vi.waitFor(() => expect(window.last()?.problems.join()).toContain('the glass is dirty'), WAIT)
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), WAIT)
  expect(window.last()?.problems).toEqual([])
  window.close()
  await running
})

test('a renderer that cannot say what it keeps shows a shot once all of it is drawn', async () => {
  const keeper = new Keeper()
  keeper.canSayWhatItKeeps = false
  const window = watching()
  const { done } = await open(keeper, window)
  const running = done()
  await vi.waitFor(() => expect(window.shown).not.toHaveLength(0), WAIT)
  expect(standings(window.shown[0])).toEqual(['none'])
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), WAIT)
  expect(window.last()?.shots[0]?.layers[0]?.source.files).toEqual({ drawn: 'draft' })
  window.close()
  await running
})

test('a file that is loaded only once is named when it changes', async () => {
  const window = watching()
  const { done } = await open(new Keeper(), window)
  const running = done()
  await vi.waitFor(() => expect(standings(window.last())).toEqual(['right']), WAIT)
  await writeFile(join(scratch, 'tea/wobble.ts'), 'export {}')
  await vi.waitFor(() => expect(window.last()?.problems[0]).toMatch(/^wobble\.ts changed; open/), WAIT)
  window.close()
  await running
})

test('whatever moves with a part that nobody measured is marked, whoever draws it', async () => {
  const keeper = new Keeper()
  const { openStudio } = await open(keeper, watching())
  const studio = openStudio()
  const cut = await studio.compileFromKept()
  await studio.improve(cut, new AbortController().signal)
  expect(standings(await studio.asItStands(cut))).toEqual(['right'])
  const [boil, ...others] = cut.shots
  if (!boil) throw new Error('no shot')
  const still = { player: 'still', files: {}, isKept: false, data: null }
  const card = boil.layers.map((layer) => ({ ...layer, name: 'card', content: { ...layer.content, source: still } }))
  const following = { ...boil, layers: [...boil.layers, ...card], wanted: { stage: { targets: [], firstKey: -1 } } }
  const { shots, problems } = await studio.asItStands({ ...cut, shots: [following, ...others] })
  expect(shots[0]?.layers.map(({ name, standing }) => [name, ...new Set(standing)])).toEqual([
    ['stage', 'guess'],
    ['card', 'guess'],
  ])
  expect(shots[1]?.layers[0]?.standing).not.toContain('guess')
  expect(problems.join()).toMatch(/boil: something moves with a part that was not measured/)
})

test('a voice that was never recorded is named', async () => {
  const { openStudio } = await open(new Keeper(), watching())
  const studio = openStudio()
  const unvoiced = vi.spyOn(ProjectFolder.prototype, 'unvoicedShots').mockResolvedValue(['boil has no voice'])
  try {
    expect((await studio.asItStands(await studio.compileFromKept())).problems).toContain('boil has no voice')
  } finally {
    unvoiced.mockRestore()
  }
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
