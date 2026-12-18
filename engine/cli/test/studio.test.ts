import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  defineVerb,
  type ExtensionContext,
  type FilmIngredients,
  type KeptWork,
  type Library,
  type NarratorSession,
  type Project,
  type Renderer,
  type Standing,
  type Verb,
} from '@wonderframe/core'
import { stagePlanOf, stagesIn } from '@wonderframe/standard'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { z } from 'zod'
import { Benchmark, type Measurement } from '../src/benchmark'
import { concurrently } from '../src/concurrently'
import { timeJobs } from '../src/job-times'
import { ProjectFolder } from '../src/project-folder'
import { RecordingSession } from '../src/recording-session'
import { ResourceLibrary } from '../src/resource-library'
import { Studio } from '../src/studio'
import { compositor, makeProject, PROFILE, renderer } from './support/stand-ins'

let scratch = ''
beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'wonderframe-test-'))
})
afterEach(() => rm(scratch, { recursive: true }))

const chosen = (part: Renderer) => [{ name: 'any', part }]

async function studioFor(choices: Partial<Project> = {}): Promise<Studio> {
  const project = await makeProject(scratch, choices)
  return new Studio(new ProjectFolder('tea', scratch), project, {
    root: scratch,
    cacheFolder: join(scratch, 'cache'),
    outputFolder: join(scratch, 'out'),
  })
}

describe('the engine makes a film from nothing but a project and its choices', () => {
  test('any renderer and compositor will do', async () => {
    const rendered: string[] = []
    const received: FilmIngredients[] = []
    const studio = await studioFor({ renderers: chosen(renderer(rendered)), compositor: compositor(received) })
    await studio.draft()
    expect(rendered).toEqual(['boil.stage draft 37', 'wait.stage draft 50'])
    const [film] = received
    expect(film?.shots.map(({ speech }) => speech?.text ?? null)).toEqual(['Lift the lid.', null])
    expect(film?.shots.map(({ labels }) => labels.map(({ lines }) => lines))).toEqual([[['The lid']], []])
    expect(film?.style).toMatchObject({ type: { family: 'Any' }, format: { id: 'square' } })
    // Whoever finishes a film sees nothing that its lock would not notice.
    expect(film?.style).not.toHaveProperty('version')
    expect(film?.style).not.toHaveProperty('looks')
  })

  test('titles are put where they were checked', async () => {
    const received: FilmIngredients[] = []
    const titles = { px: 80, weight: 600, lineHeight: 1, letterWidth: 0.5, widthPx: 900 }
    const profile = { ...PROFILE, type: { ...PROFILE.type, titles } }
    const studio = await studioFor({ compositor: compositor(received), profile })
    const write = { verb: 'write', words: 'lid', at: 'top', seconds: 1 }
    const shots = [{ id: 'card', layers: [], beats: [{ cue: 'start', actions: [write] }] }]
    await writeFile(join(scratch, 'tea/production.json'), JSON.stringify({ id: 'tea', shots }))
    await studio.draft()
    const [title] = received[0]?.shots[0]?.titles ?? []
    // Seven letters of 40 pixels, in the middle of the safe area and at its top, because captions are at the bottom.
    expect(title).toMatchObject({ lines: ['The lid'], left: 400, top: 50, width: 280, height: 80 })
  })

  test('another profile changes the film, not the project', async () => {
    const received: FilmIngredients[] = []
    const { pacing } = PROFILE
    const slower = { ...PROFILE, id: 'slower', pacing: { ...pacing, tailSeconds: 2 } }
    await (await studioFor({ compositor: compositor(received) })).draft()
    await (await studioFor({ compositor: compositor(received), profile: slower })).draft()
    const [first, second] = received.map(({ name, durationInFrames }) => ({ name, frames: durationInFrames }))
    expect(second?.name).not.toBe(first?.name)
    expect(second?.frames).toBeGreaterThan(first?.frames ?? 0)
  })

  test('only the reviews a project chose can stop it', async () => {
    await expect((await studioFor()).survey()).resolves.toBeDefined()
    const strict = { id: 'strict', examine: async () => ['boil: no kettle is this quiet'] }
    await expect((await studioFor({ reviews: [strict] })).survey()).rejects.toThrow(/no kettle is this quiet/)
  })

  test('a film that fails halfway leaves the last good one alone, and nothing beside it', async () => {
    const standIn = compositor()
    const failing = {
      ...standIn,
      start: (context: ExtensionContext) => ({
        ...standIn.start(context),
        prepare: async () => {
          const halfway = async (file: string) => {
            await writeFile(file, 'half a fi')
            throw new Error('the disk is full')
          }
          return { video: halfway, still: halfway, storyboard: halfway }
        },
      }),
    }
    await (await studioFor()).draft()
    await expect((await studioFor({ compositor: failing })).draft()).rejects.toThrow('the disk is full')
    expect(await readFile(join(scratch, 'out/tea-draft.mp4'), 'utf8')).toBe('a picture')
    expect((await readdir(join(scratch, 'out'))).sort()).toEqual(['.unfinished', 'tea-draft.mp4'])
  })

  test('what an extension leaves out is refused plainly', async () => {
    const studio = await studioFor()
    await expect(studio.measure('final')).rejects.toThrow(/stand-in cannot time its frames/)
    const film = await studio.asItStands(await studio.compileFromKept())
    await expect(studio.openWindow(film)).rejects.toThrow(/no interactive preview/)
    await expect(studio.open('boil')).rejects.toThrow(/cannot save/)
  })
})

describe('a project folder', () => {
  const choices = {
    id: 'tea',
    summary: 'Tea',
    keywords: [],
    format: 'any/square',
    language: 'en',
    renderers: ['any'],
    compositor: 'any',
    narrator: null,
    reviews: [],
    packs: [],
  }
  const declare = async (file: string, data: unknown) => {
    await makeProject(scratch)
    await writeFile(join(scratch, 'tea', file), typeof data === 'string' ? data : JSON.stringify(data))
    return new ProjectFolder('tea', scratch)
  }

  test('must say how it is made', async () => {
    await makeProject(scratch)
    await expect(new ProjectFolder('tea', scratch).choices()).rejects.toThrow('no project.json')
  })

  test('never falls back on a look of ours', async () => {
    await expect((await declare('project.json', choices)).choices()).rejects.toThrow('does not choose a profile')
  })

  test('is told which file is wrong, and where', async () => {
    const misspelled = { ...choices, profile: 'any', rendrer: 'any' }
    await expect((await declare('project.json', misspelled)).choices()).rejects.toThrow(/project\.json:(.|\n)*rendrer/)
    await expect((await declare('project.json', '{ "id": ')).choices()).rejects.toThrow(/project\.json is not JSON/)
    const unfinished = { id: 'tea', shots: [{ id: 'boil' }] }
    await expect((await declare('production.json', unfinished)).production()).rejects.toThrow(/at shots\[0\]\.layers/)
  })
})

describe('checking after an edit', () => {
  const measuring = (kept: boolean, started: string[]): Renderer => {
    const standIn = renderer()
    return {
      ...standIn,
      start: (context) => {
        const session = standIn.start(context)
        return {
          ...session,
          survey: async (...request) => {
            started.push('survey')
            return session.survey(...request)
          },
          kept: {
            survey: async (scene) => (kept ? session.survey(scene, { isCalibrated: false }) : undefined),
            places: async () => undefined,
            pictures: async () => ({ source: { player: 'frames', files: {}, isKept: true, data: null }, standing: [] }),
          },
        }
      },
    }
  }

  test('measures nothing, and says which shots nobody has measured', async () => {
    const started: string[] = []
    expect((await (await studioFor({ renderers: chosen(measuring(false, started)) })).check()).unmeasured).toEqual([
      'boil',
      'wait',
    ])
    expect((await (await studioFor({ renderers: chosen(measuring(true, started)) })).check()).unmeasured).toEqual([])
    expect((await (await studioFor()).check()).unmeasured).toEqual(['boil', 'wait'])
    expect(started).toEqual([])
  })

  test('still objects to what was measured, and to what the project itself forbids', async () => {
    const { standards } = PROFILE
    const strict = { ...PROFILE, standards: { ...standards, smallestSubjectPx: 900 } }
    const studio = await studioFor({ renderers: chosen(measuring(true, [])), profile: strict })
    await expect(studio.check()).rejects.toThrow(/boil/)
    const review = { id: 'strict', examine: async () => ['no kettle is this quiet'] }
    await expect((await studioFor({ reviews: [review] })).check()).rejects.toThrow('no kettle is this quiet')
  })

  test('names everything that is missing at once, whoever misses it', async () => {
    const { speech: _, ...silent } = PROFILE
    const refusing = (why: string) => () => {
      throw new Error(why)
    }
    const [drawing] = chosen(measuring(true, []))
    if (!drawing) throw new Error('nobody draws')
    const { start } = drawing.part
    const unpainted = {
      ...drawing.part,
      start: (given: Parameters<Renderer['start']>[0]) => ({ ...start(given), lacks: () => ['no paint'] }),
    }
    const studio = await studioFor({
      profile: silent,
      renderers: [{ name: 'ink', part: unpainted }],
      compositor: { ...compositor(), start: refusing('no skin') },
      narrator: { id: 'any', start: refusing('no voice') },
    })
    const refusal = String(await studio.check().catch((error: unknown) => error))
    for (const gap of ['no skin', 'no voice', 'nothing about speech', 'no paint']) expect(refusal).toContain(gap)
    expect(refusal.match(/no paint/g)).toHaveLength(1)
  })

  test('finds out now that the narrator was not told how to sound, instead of on the day of recording', async () => {
    const narrator = {
      id: 'any',
      start: () => {
        throw new Error('nobody said how it sounds')
      },
    }
    await expect((await studioFor({ narrator })).check()).rejects.toThrow('nobody said how it sounds')
  })

  test('tells an editor which names exist in this project', async () => {
    await (await studioFor()).writeSchema()
    const { $defs } = JSON.parse(await readFile(join(scratch, 'cache/production.schema.json'), 'utf8'))
    expect($defs).toMatchObject({
      Part: { enum: ['kettle.lid', 'kettle.whole'] },
      Control: { enum: expect.arrayContaining(['stage.orbit', 'kettle.lid']) },
      Position: { enum: ['hidden', 'home', 'off', 'on', 'shown'] },
      Framing: { enum: ['any'] },
      WordsKey: { enum: ['boil', 'lid'] },
      ResourceId: { enum: ['tea/kettle', 'tea/kitchen'] },
    })
    expect(JSON.stringify($defs.Layer)).toMatch(/"const":"picture".*"const":"stage"/)
    const offered = JSON.stringify($defs.Action)
    for (const verb of ['run', 'annotate', 'attend', 'reveal']) expect(offered).toContain(`"const":"${verb}"`)
  })
})

test('what is followed is measured, and then everything is worked out again with its place', async () => {
  const asked: (readonly string[])[] = []
  const tracking: Renderer = {
    ...renderer(),
    start: (context) => ({
      ...renderer().start(context),
      places: async (drawing, targets) => {
        const { firstKey, durationInFrames } = stagePlanOf(drawing)
        asked.push(targets)
        const track = Array.from({ length: durationInFrames + 10 }, () => [7, 0, 0] as const)
        return { firstKey, tracks: Object.fromEntries(targets.map((target) => [target, track])) }
      },
    }),
  }
  const follow = defineVerb({
    data: z.strictObject({}),
    play(_, score) {
      const place = score.place('kettle.lid')
      score.control('stage.orbit').layer((frame) => place(frame)[0])
    },
  }) as unknown as Verb
  const project = await makeProject(scratch, { renderers: chosen(tracking) })
  const { library } = project
  const following: Library = {
    names: [...library.names, 'follow'],
    curveNames: library.curveNames,
    layerNames: library.layerNames,
    verb: async (name) => (name === 'follow' ? follow : library.verb(name)),
    phrase: (name) => library.phrase(name),
    curve: (name) => library.curve(name),
    layer: (name) => library.layer(name),
    afresh: () => following,
  }
  const file = join(scratch, 'tea/production.json')
  const production = JSON.parse(await readFile(file, 'utf8'))
  production.shots[1].beats = [{ cue: 'start', actions: [{ verb: 'follow' }] }]
  await writeFile(file, JSON.stringify(production))
  const places = { root: scratch, cacheFolder: join(scratch, 'cache'), outputFolder: join(scratch, 'out') }
  const studio = new Studio(new ProjectFolder('tea', scratch), { ...project, library: following }, places)
  const { shots } = await studio.compile()
  expect(asked).toEqual([['kettle.lid']])
  expect(new Set(shots.flatMap(stagesIn)[1]?.around.orbit)).toEqual(new Set([7]))
})

test('a resource is found wherever its owner keeps it, and one that is wrong or missing is named', async () => {
  const studio = await studioFor()
  const boil = async (id: string) => {
    const file = join(scratch, 'tea/production.json')
    const production = JSON.parse(await readFile(file, 'utf8'))
    for (const { layers } of production.shots) for (const { cast } of layers) if (cast?.kettle) cast.kettle.id = id
    await writeFile(file, JSON.stringify(production))
    return studio.compile()
  }
  await expect(boil('tea/pot')).rejects.toThrow('tea/pot')
  await expect(boil('milk/jug')).rejects.toThrow('milk')
  await writeFile(join(scratch, 'tea/resources/kettle/resource.json'), '{ "summary": "Half a kettle" }')
  await expect(boil('tea/kettle')).rejects.toThrow('resource.json')
})

test('one resource that cannot be read is named, and hides no other', async () => {
  const { owners } = await makeProject(scratch)
  const library = new ResourceLibrary(owners)
  expect((await library.search(['kettle'])).found.map(({ id }) => id)).toEqual(['tea/kettle'])
  await writeFile(join(scratch, 'tea/resources/kitchen/resource.json'), '{ "summary": ')
  const { found, wrong } = await library.search(['kettle'])
  expect(found.map(({ id }) => id)).toEqual(['tea/kettle'])
  expect(wrong).toEqual([expect.stringContaining('kitchen')])
})

test('everything that a resource contains comes with it', async () => {
  const { owners } = await makeProject(scratch)
  const thing = { summary: 'A thing', licence: 'invented', parts: {}, surfaces: {}, forms: { sketch: './x' } }
  const contains = { one: { id: 'tea/cup', on: 'top' }, other: { id: 'tea/spoon', on: 'top' } }
  for (const [name, more] of Object.entries({ tray: { marks: { top: 'Its top' }, contains }, cup: {}, spoon: {} })) {
    await mkdir(join(scratch, 'tea/resources', name))
    await writeFile(join(scratch, 'tea/resources', name, 'resource.json'), JSON.stringify({ ...thing, ...more }))
  }
  const { catalogue, missing } = await new ResourceLibrary(owners).load(['tea/tray'])
  expect(missing).toEqual([])
  expect(catalogue.all.map(({ id }) => id).sort()).toEqual(['tea/cup', 'tea/spoon', 'tea/tray'])
})

const KEEPS_NOTHING: KeptWork = {
  survey: async () => undefined,
  places: async () => undefined,
  pictures: async (_, frames) => ({
    source: { player: 'frames', files: {}, isKept: true, data: null },
    standing: Array<Standing>(frames).fill('none'),
  }),
}

describe('what a check and a draft say out loud', () => {
  const kettle = () => join(scratch, 'tea/resources/kettle/resource.json')
  const rewrite = async (file: string, change: (data: never) => object) =>
    writeFile(file, JSON.stringify(change(JSON.parse(await readFile(file, 'utf8')) as never)))

  test('a default that nobody approved, each time, and a final refuses it', async () => {
    const said = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try {
      const studio = await studioFor()
      await rewrite(kettle(), ({ controls: { lid }, ...rest }: { controls: { lid: { default: object } } }) => ({
        ...rest,
        controls: { lid: { ...lid, default: { ...lid.default, approved: null } } },
      }))
      for (const work of [() => studio.check(), () => studio.draft()]) {
        said.mockClear()
        await work()
        expect(said.mock.calls.flat().join('\n')).toContain('the usual time of "kettle.lid" is a default')
      }
      await expect(studio.final()).rejects.toThrow('nobody approved')
    } finally {
      said.mockRestore()
    }
  })

  test('that nobody explains a meaning, and that nobody has measured a claim', async () => {
    const tooHigh = vi.fn(async () => ({ heights: [4], surfaces: [], lamps: [] }))
    const studioWith = async (meanings: Project['meanings'], more: object = {}) => {
      const studio = await studioFor({
        meanings,
        profile: { ...PROFILE, bindings: { 'any/table': 'tea/kitchen' } },
        renderers: chosen({
          ...renderer(),
          start: (context) => ({
            ...renderer().start(context),
            inspect: tooHigh,
            ...more,
          }),
        }),
      })
      await rewrite(join(scratch, 'tea/resources/kitchen/resource.json'), (kitchen: object) => ({
        ...kitchen,
        fits: ['any/table'],
      }))
      await rewrite(join(scratch, 'tea/production.json'), ({ shots }: { shots: { layers: object[] }[] }) => ({
        id: 'tea',
        shots: shots.map((shot) => ({
          ...shot,
          layers: shot.layers.map((each) => ({ ...each, set: { fits: 'any/table' } })),
        })),
      }))
      return studio
    }
    await expect((await studioWith({})).check()).rejects.toThrow('says what "any/table" means')
    const level = { height: 0, width: 1, depth: 1, within: 0.1, share: 1 }
    const explained = { 'any/table': { summary: 'A table', level } }
    const studio = await studioWith(explained)
    expect((await studio.check()).unproven).toEqual(['whether "tea/kitchen" fits "any/table"'])
    const { problems } = await studio.asItStands(await studio.compileFromKept())
    expect(problems.join('\n')).toContain('whether "tea/kitchen" fits "any/table": not measured yet')
    expect(tooHigh).not.toHaveBeenCalled()
    await studio.improve(await studio.compileFromKept(), new AbortController().signal)
    expect(tooHigh).toHaveBeenCalledOnce()
    const objection = '"tea/kitchen" says that it fits "any/table", and it does not'
    await expect(studio.survey()).rejects.toThrow(objection)
    const remembering = { kept: { ...KEEPS_NOTHING, inspect: tooHigh } }
    await expect((await studioWith(explained, remembering)).check()).rejects.toThrow(objection)
  })
})

describe('recording a voice', () => {
  const spoken: string[] = []
  const narrator: NarratorSession = {
    id: 'stand-in',
    fingerprint: 'v1',
    async speak({ text }) {
      spoken.push(text)
      const times = [...text].map((_, index) => index + 1)
      const audio = new TextEncoder().encode(text)
      return { audio, fileType: 'wav', characterStartSeconds: times, characterEndSeconds: times }
    },
  }
  const signal = new AbortController().signal
  const session = (...texts: string[]) =>
    new RecordingSession(
      new ProjectFolder('tea', scratch),
      narrator,
      texts.map((text, index) => ({ key: `line-${index}`, text })),
    )

  beforeEach(async () => {
    spoken.length = 0
    await makeProject(scratch)
  })

  test('says what is missing without speaking', async () => {
    expect(await session('One.', 'Two.').missing()).toEqual(['line-0', 'line-1'])
    expect(spoken).toEqual([])
  })

  test('pays for a take once, and again only when the words around it change', async () => {
    await session('One.', 'Two.', 'Three.').record(signal)
    expect(spoken).toEqual(['One.', 'Two.', 'Three.'])
    await access(join(scratch, 'tea/narration/line-0.wav'))
    expect((await session('One.', 'Two.', 'Three.').record(signal)).recorded).toEqual([])
    const edited = await session('One.', 'Two.', 'Four.').record(signal)
    expect(edited).toEqual({ recorded: ['line-1', 'line-2'], reused: ['line-0'] })
  })

  test('a film with a voice may not lose it', async () => {
    const studio = await studioFor()
    await session('Something older.').record(signal)
    await expect(studio.draft()).rejects.toThrow(/lose its voice:\n {2}boil/)
    await expect(studio.final()).rejects.toThrow(/cannot be a final yet:\n {2}boil/)
  })
})

test('work is shared out a few at a time, and answers keep their order', async () => {
  let running = 0
  let most = 0
  const doubled = await concurrently([5, 1, 4, 2, 3], 2, async (item) => {
    running += 1
    most = Math.max(most, running)
    await new Promise((resolve) => setTimeout(resolve, item))
    running -= 1
    return item * 2
  })
  expect(doubled).toEqual([10, 2, 8, 4, 6])
  expect(most).toBe(2)
})

test('jobs are timed in a cache of their own, and one changed word reaches the picture', async () => {
  const received: FilmIngredients[] = []
  const folders = new Set<string>()
  const standIn = compositor(received)
  const watched = {
    ...standIn,
    start: (context: ExtensionContext) => {
      folders.add(context.cacheFolder)
      return standIn.start(context)
    },
  }
  const project = await makeProject(scratch, { compositor: watched })
  const cacheFolder = join(scratch, 'cache')
  const places = { root: scratch, cacheFolder, outputFolder: join(scratch, 'out') }
  const times = await timeJobs(new ProjectFolder('tea', scratch), project, places)
  expect(times.map(({ job }) => job)).toContain('storyboard, one more word')
  expect(received.map(({ shots }) => shots[0]?.speech?.text)).toContain('Lift the lid. Again.')
  expect(await readFile(join(scratch, 'tea/words/en.json'), 'utf8')).not.toContain('Again')
  // A second empty folder, or a "cold" storyboard would find its survey already made.
  expect(folders.size).toBe(2)
  for (const folder of folders) {
    expect(folder).toContain(join(cacheFolder, 'timings'))
    await expect(access(folder)).rejects.toThrow()
  }
})

describe('a benchmark', () => {
  const measured = (frame: number): Measurement[] => [
    { shot: 'one', quality: 'final', cost: { frame, peakMemoryGb: 2 } },
  ]

  test('objects only when a frame takes clearly longer, and judges each look by itself', async () => {
    const benchmark = new Benchmark(scratch, 'test')
    expect(await benchmark.compare(measured(6))).toEqual(['test/one/final has no baseline yet'])
    await benchmark.accept(measured(6), 'the first one')
    expect(await benchmark.compare(measured(6.5))).toEqual([])
    expect(await benchmark.compare(measured(8))).toEqual([expect.stringContaining('8 s a frame, was 6 s')])
    expect(await new Benchmark(scratch, 'other').compare(measured(6))).toEqual([expect.stringContaining('no baseline')])
    expect(await readFile(join(scratch, 'baseline.json'), 'utf8')).toContain('the first one')
  })

  test('accepts a new baseline only for what was worse or had none, and leaves the rest as they were', async () => {
    const benchmark = new Benchmark(scratch, 'test')
    await benchmark.accept(measured(6), 'the first one')
    const two = (frame: number): Measurement[] => [
      ...measured(frame),
      { shot: 'two', quality: 'final', cost: { frame: 3, peakMemoryGb: 1 } },
    ]
    expect(await benchmark.accept(two(6.5), 'the second shot is new')).toEqual(['test/two/final'])
    const kept = JSON.parse(await readFile(join(scratch, 'baseline.json'), 'utf8'))
    expect([kept['test/one/final'].because, kept['test/one/final'].seconds]).toEqual(['the first one', 6])
    expect(kept['test/two/final'].because).toBe('the second shot is new')
  })

  test('tightens the baseline of a shot that became clearly faster, and says why', async () => {
    const benchmark = new Benchmark(scratch, 'test')
    await benchmark.accept(measured(6), 'the first one')
    expect(await benchmark.accept(measured(4), 'something else got slower')).toEqual(['test/one/final'])
    const { seconds, because } = JSON.parse(await readFile(join(scratch, 'baseline.json'), 'utf8'))['test/one/final']
    expect([seconds, because]).toEqual([4, expect.stringContaining('tighter')])
    expect(await benchmark.compare(measured(6))).toEqual([expect.stringContaining('6 s a frame, was 4 s')])
  })
})
