import { execFile, spawn } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import {
  FinishedProject,
  finishedProjects,
  Installed,
  ProjectFolder,
  ProtectedFiles,
  ResourceLibrary,
  workspace,
} from '@wonderframe/cli'
import { ProfileSchema, type ResourceDefinition } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import {
  exists,
  INSTALLED,
  LAYERS,
  livingProjects,
  movementFiles,
  packages,
  playerFiles,
  ROOT,
  textFiles,
} from './repository'
import {
  bareNumbers,
  borrowedMovements,
  codeInFilm,
  colours,
  escapingImports,
  forbiddenDependencies,
  foreignPython,
  loops,
  mentions,
  numbersWithoutKind,
  type OwnWords,
  overheard,
  ownedNames,
  reachingMovements,
  reachingPictures,
  rememberingPictures,
  styledResources,
  thinkingWhileDrawing,
  undeclaredResources,
} from './rules'

const all = await packages()
const projects = all.filter(({ layer }) => layer === 'projects')
const CODE = /\.([cm]?[jt]sx?|py|sh)$/
/** A profile could hold its skin anywhere. */
const DRAWING = /^(extensions\/(compositor|renderer)-|profiles\/).*\.tsx?$/
/**
 * Whatever makes a film's pictures or plays them. Not what starts a renderer, marks a preview or lays out a storyboard,
 * because none of that is in a film.
 */
const MAKES_PICTURES =
  /^extensions\/(renderer-[^/]+\/(?!test\/).*\.py$|compositor-[^/]+\/src\/(kit\/|players\/|(film|film-video|layers|titles)\.tsx$))/
/** Where the numbers that an extension decides for itself are listed, each with its kind and its reason. */
const TABLES_OF_VALUES = /\/values\.(py|ts)$/
const SHARED_CODE = ['engine', 'extensions']
/** Everything an agent or a person reads as true for every film. */
const SHARED_WORDS = [
  ...SHARED_CODE,
  'docs',
  '.claude',
  '.githooks',
  'CLAUDE.md',
  'README.md',
  'package.json',
  'biome.json',
  'ruff.toml',
  'tsconfig.json',
  'vitest.config.ts',
  'vitest.full.config.ts',
  'test/proofs',
  'test/health.ts',
  '.env.example',
]
/** Remotion wrote these skills, not us. */
const WRITTEN_BY_OTHERS = /^extensions\/compositor-remotion\/\.claude\//
const READABLE = /\.(ts|tsx|py|md|json|toml|example)$|pre-commit$/

const living = await livingProjects(all)
const run = promisify(execFile)

/** Which of these paths Git ignores, asked once for all of them. */
function ignoredByGit(paths: readonly string[]): Promise<Set<string>> {
  const git = spawn('git', ['check-ignore', '--stdin', '-z'], { cwd: ROOT })
  let out = ''
  git.stdout.on('data', (chunk: Buffer) => {
    out += chunk.toString()
  })
  git.stdin.end(paths.map((path) => `${path}\0`).join(''))
  return new Promise((done, failed) => {
    git.on('error', failed)
    git.on('close', () => done(new Set(out.split('\0').filter(Boolean))))
  })
}
const open = (id: string) => new Installed(workspace).open(new ProjectFolder(id))

/** `extensions/pack-tea/resources/cup`, for each there is. */
async function resourceFolders(): Promise<string[]> {
  const definitions = await textFiles(LAYERS, /^[^/]+\/[^/]+\/resources\/[^/]+\/resource\.json$/)
  return definitions.map(({ path }) => path.replace('/resource.json', ''))
}

async function wordsOfPacks(): Promise<OwnWords[]> {
  const definitions = await textFiles(['extensions'], /^extensions\/pack-[^/]+\/resources\/[^/]+\/resource\.json$/)
  return definitions.map(({ path, text }) => {
    const [pack = '', rest = ''] = path.split('/resources/')
    return { pack, words: [rest.replace('/resource.json', ''), ...Object.keys(JSON.parse(text).parts ?? {})] }
  })
}

function ownerOf(resource: string): string {
  return (resource.split('/')[1] ?? '').replace(/^pack-/, '')
}

describe('dependencies point one way', () => {
  test('between packages, and never in a circle', () => {
    expect(forbiddenDependencies(all)).toEqual([])
    expect(loops(all)).toEqual([])
  })

  test('and nothing climbs out of its package', async () => {
    expect(escapingImports(await textFiles(LAYERS, /\.tsx?$/))).toEqual([])
  })

  test('in Python too', async () => {
    const films = living.map((id) => `projects/${id}`)
    const files = (await textFiles(['extensions', 'profiles', ...films], /\.py$/)).filter(
      ({ path }) => !path.startsWith('extensions/renderer-'),
    )
    expect(files.length).toBeGreaterThan(5)
    expect(foreignPython(files, all)).toEqual([])
  })
})

test('the engine works out every value, and what draws only plays them', async () => {
  const movements = (await movementFiles(all)).map(({ path }) => path)
  const drawing = (await textFiles(['extensions', 'profiles'], DRAWING)).filter(
    ({ path }) => !(path.includes('/test/') || movements.includes(path)),
  )
  expect(drawing.length).toBeGreaterThan(8)
  expect(borrowedMovements(drawing, movements)).toEqual([])
  expect(thinkingWhileDrawing([...drawing, ...(await playerFiles(all))])).toEqual([])
})

test('whatever moves or draws sees its frame, and nothing of the world', async () => {
  const files = await movementFiles(all)
  expect(files.length).toBeGreaterThan(7)
  expect(reachingMovements(files)).toEqual([])
  const components = (
    await textFiles(['extensions', 'profiles'], /^(extensions\/compositor-|profiles\/).*\.tsx$/)
  ).filter(({ path }) => !(path.includes('/test/') || WRITTEN_BY_OTHERS.test(path)))
  expect(components.length).toBeGreaterThan(8)
  const players = await playerFiles(all)
  expect(reachingPictures([...components, ...players])).toEqual([])
  // The rest of a compositor may wait for a typeface, or watch a window. What draws a frame may not.
  const drawsOneFrame = components.filter(({ path }) => /^profiles\/|\/(kit|players)\/|\/layers\.tsx$/.test(path))
  expect(drawsOneFrame.length).toBeGreaterThan(5)
  expect(rememberingPictures([...drawsOneFrame, ...players])).toEqual([])
})

test('the core knows no verb, curve, renderer or kind of layer by name', async () => {
  const core = (await textFiles(['engine/core'], /\.(tsx?|json)$/)).filter(({ text }) => text.includes('@wonderframe/'))
  expect(core.map(({ path }) => path)).toEqual(['engine/core/package.json'])
  const source = await textFiles(['engine/core/src'], /\.ts$/)
  expect(
    source.filter(({ text }) =>
      /'(settle|cruise|snap|run|reveal|annotate|attend|write|stage|picture|frames|still)'(?! in )/.test(text),
    ),
  ).toEqual([])
})

/** Everything a stage, a picture or their players are called, as code would name them. */
const LAYER_NAMES = /(['"`])(stage|picture|frames|still)\1(?! in )/

test('nor does the rest of the engine know a kind of layer by name', async () => {
  const source = await textFiles(['engine/cli/src', 'engine/cache/src'], /\.ts$/)
  expect(source.length).toBeGreaterThan(10)
  expect(source.filter(({ text }) => LAYER_NAMES.test(text)).map(({ path }) => path)).toEqual([])
})

describe('shared code and documents belong to no film and no look', () => {
  test('they name no project and no profile', async () => {
    const files = (await textFiles(SHARED_WORDS, READABLE)).filter(({ path }) => !WRITTEN_BY_OTHERS.test(path))
    expect(files.length).toBeGreaterThan(80)
    expect(mentions(files, ownedNames(all), await wordsOfPacks())).toEqual([])
  })

  test('they choose no colour', async () => {
    const sources = (await textFiles(SHARED_CODE, CODE)).filter(({ path }) => !path.includes('/test/'))
    expect(colours(sources)).toEqual([])
  })

  test('what makes pictures keeps its numbers in one table, where each has a kind', async () => {
    const files = (await textFiles(['extensions'], CODE)).filter(({ path }) => MAKES_PICTURES.test(path))
    expect(files.length).toBeGreaterThan(0)
    expect(bareNumbers(files.filter(({ path }) => !TABLES_OF_VALUES.test(path)))).toEqual([])
    const tables = files.filter(({ path }) => TABLES_OF_VALUES.test(path))
    expect(tables.length).toBeGreaterThan(0)
    expect(numbersWithoutKind(tables)).toEqual([])
    const [table] = tables
    const planted = { path: 'values.py', text: `${table?.text}\nGLOW = 0.3\n\nclass Odd:\n    GLOW = 0.4\n` }
    expect(numbersWithoutKind([planted])).toEqual(['values.py has 0.3', 'values.py has 0.4'])
  })

  test('every project is in production or declares its finished work', async () => {
    const projects = all.filter(({ layer }) => layer === 'projects').map(({ folder }) => folder)
    const finished = await finishedProjects(workspace)
    expect(projects.filter((id) => living.includes(id) === finished.includes(id))).toEqual([])
    // And a finished one says what it was and what made it, which outlives the engine that made it.
    for (const id of finished) {
      const { folder, name } = workspace.shelfOf(id)
      expect(await new FinishedProject(ROOT, new ProjectFolder(name, folder, id)).recordProblems(), id).toEqual([])
      // `npm run format` rewrote what it kept once, so no tool may reach it, whatever any setting says.
      const biome = await run(join(ROOT, 'node_modules/.bin/biome'), ['check', join(folder, name)], { cwd: ROOT }).then(
        ({ stdout, stderr }) => stdout + stderr,
        (error: { stdout?: string; stderr?: string }) => `${error.stdout ?? ''}${error.stderr ?? ''}`,
      )
      expect(biome, id).toContain('Checked 0 files')
      // And what Git does not hold is kept out of it on purpose, as the plates are, so it cannot be added by accident.
      const names = await new ProtectedFiles(ROOT, join(folder, name)).names()
      const tracked = new Set((await run('git', ['ls-files', '-z'], { cwd: ROOT })).stdout.split('\0'))
      const untracked = names.filter((file) => !tracked.has(file))
      const ignored = await ignoredByGit(untracked)
      expect(
        untracked.filter((file) => !ignored.has(file)),
        id,
      ).toEqual([])
    }
  })

  test('nothing lives outside the four layers', async () => {
    const entries = await readdir(ROOT, { withFileTypes: true })
    const folders = entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map(({ name }) => name)
    expect(folders.filter((name) => ![...LAYERS, 'docs', 'test', 'node_modules', 'out'].includes(name))).toEqual([])
  })
})

describe('every profile stands alone', () => {
  const profiles = all.filter(({ layer }) => layer === 'profiles')

  test('there are at least two, so that "interchangeable" means something', () => {
    expect(profiles.length).toBeGreaterThan(1)
  })

  test.each(profiles.map(({ folder }) => [folder]))(
    '%s is valid by itself, inheriting from no other',
    async (folder) => {
      const file = join(ROOT, 'profiles', folder, 'profile.json')
      expect(ProfileSchema.parse(JSON.parse(await readFile(file, 'utf8'))).id).toBe(folder)
      expect(await exists(join(ROOT, 'profiles', folder, 'CLAUDE.md'))).toBe(true)
    },
  )
})

test('nothing about one film or look is told to whoever only reads nearby', async () => {
  // A finished film has its own record, and nothing left to explain.
  const told = (await textFiles(['profiles', 'projects'], /(^|\/)CLAUDE\.md$|\/\.claude\//)).filter(
    ({ path }) => path.startsWith('profiles/') || living.some((id) => path.startsWith(`projects/${id}/`)),
  )
  expect(told.length).toBeGreaterThan(living.length)
  expect(overheard(told)).toEqual([])
})

test('a profile says the same version in both places, because a lock goes by it', async () => {
  const versionIn = async (file: string) => JSON.parse(await readFile(join(ROOT, file), 'utf8')).version
  for (const { layer, folder } of all.filter((each) => each.layer === 'profiles')) {
    const place = `${layer}/${folder}`
    expect(await versionIn(`${place}/package.json`), place).toBe(await versionIn(`${place}/profile.json`))
  }
})

describe('every project', () => {
  test.each(projects.map(({ folder }) => [folder]))('%s has its own instructions', async (folder) => {
    expect(await exists(join(ROOT, 'projects', folder, 'CLAUDE.md'))).toBe(true)
  })

  test.each(living.map((id) => [id]))('%s makes every choice', async (id) => {
    expect((await open(id)).owners.map(({ name }) => name)).toContain(id)
  })

  test('is data, finished or not, so there is one engine', async () => {
    const packages = await textFiles(['projects'], /^projects\/.+\/package\.json$/, INSTALLED)
    expect(packages.map(({ path }) => path)).toEqual([])
    expect(codeInFilm(await textFiles(['projects'], CODE, INSTALLED))).toEqual([])
    // A profile's own films are films too.
    const shown = await textFiles(['profiles'], /^profiles\/[^/]+\/films\/.*\.([cm]?[jt]sx?|py|sh)$/, INSTALLED)
    expect(codeInFilm(shown.map((file) => ({ ...file, path: file.path.split('/').slice(2).join('/') })))).toEqual([])

    // An engine of its own, the mistake this has to notice, is caught wherever in the film it is put.
    const engine = ['toolkit/film/index.ts', 'studio/src/root.tsx', 'stage/episode.ts', 'index.ts']
    expect(codeInFilm(engine.map((path) => ({ path: `projects/tea/${path}`, text: '' })))).toHaveLength(engine.length)
  })
})

describe('every resource, whoever owns it', () => {
  test('is defined as a resource must be', async () => {
    const folders = await resourceFolders()
    expect(folders.length).toBeGreaterThan(2)
    const owners = new Map(folders.map((folder) => [ownerOf(folder), join(ROOT, folder, '../..')]))
    const library = new ResourceLibrary([...owners].map(([name, folder]) => ({ name, folder })))
    expect((await library.load(await library.ids())).missing).toEqual([])
  })

  test('says which other resources its drawing reads', async () => {
    const folders = await resourceFolders()
    const definitions = new Map(
      await Promise.all(
        folders.map(async (folder) => {
          const text = await readFile(join(ROOT, folder, 'resource.json'), 'utf8')
          return [folder, JSON.parse(text) as ResourceDefinition] as const
        }),
      ),
    )
    const files = (await textFiles(LAYERS, /\.py$/)).filter(({ path }) => /^[^/]+\/[^/]+\/resources\//.test(path))
    expect(files.length).toBeGreaterThan(2)
    expect(undeclaredResources(files, definitions)).toEqual([])
  })

  test('lets a profile choose how it looks', async () => {
    const files = (await textFiles(LAYERS, CODE)).filter(({ path }) => /^[^/]+\/[^/]+\/resources\//.test(path))
    expect(files.length).toBeGreaterThan(2)
    expect(styledResources(files)).toEqual([])
  })
})

describe('these rules notice what they are for', () => {
  test('instructions that load by themselves', () => {
    const good = 'Status: new. Run `npm run wf explain tea`.'
    expect(overheard([{ path: 'projects/tea/CLAUDE.md', text: good }])).toEqual([])
    expect(overheard([{ path: 'projects/tea/CLAUDE.md', text: 'Always use blue.' }])).toHaveLength(1)
    expect(overheard([{ path: 'profiles/tea/CLAUDE.md', text: good.padEnd(5000, '.') }])).toHaveLength(1)
    expect(overheard([{ path: 'profiles/tea/.claude/skills/pour/SKILL.md', text: '' }])).toHaveLength(1)
    expect(overheard([{ path: 'profiles/tea/films/cup/.claude/x.md', text: '' }])).toHaveLength(1)
  })

  const blank = { folder: 'x', keywords: [], dependencies: [] }
  const core = { ...blank, layer: 'engine', name: '@wonderframe/core' } as const
  const look = { ...blank, layer: 'profiles', folder: 'night-shift', name: '@wonderframe/profile-night-shift' } as const
  const film = {
    ...blank,
    layer: 'projects',
    folder: 'tea',
    name: '@wonderframe/project-tea',
    keywords: ['Earl'],
  } as const

  test.each([
    ['an engine that loads a look', { ...core, dependencies: [look.name] }],
    ['a look that inherits from another', { ...look, name: '@wonderframe/profile-dawn', dependencies: [look.name] }],
    ['a film that borrows from another', { ...film, name: '@wonderframe/project-milk', dependencies: [film.name] }],
    [
      'a package that does not exist',
      { ...film, name: '@wonderframe/project-milk', dependencies: ['@wonderframe/style'] },
    ],
  ])('%s', (_, guilty) => {
    expect(forbiddenDependencies([core, look, film, guilty])).toHaveLength(1)
  })

  test('a compositor that needs a pack, and packs that need each other', () => {
    const extension = (folder: string, dependencies: string[] = []) =>
      ({ ...blank, layer: 'extensions', folder, name: `@wonderframe/${folder}`, dependencies }) as const
    const compositor = extension('compositor-ink')
    const tea = extension('pack-tea', [compositor.name])
    expect(forbiddenDependencies([compositor, tea])).toEqual([])
    expect(forbiddenDependencies([extension('compositor-ink', [tea.name]), tea])).toHaveLength(1)
    expect(forbiddenDependencies([extension('review-ink', [tea.name]), tea, compositor])).toHaveLength(1)
    expect(loops([compositor, tea])).toEqual([])
    expect(loops([extension('pack-cup', [tea.name]), extension('pack-tea', ['@wonderframe/pack-cup'])])).toHaveLength(2)
  })

  test.each([
    ['nightShift'],
    ['night_shift'],
    ['the Night Shift look'],
    ['profile-night-shift'],
    ['projects/tea'],
    ['Earl waves'],
  ])('shared text that says "%s"', (text) => {
    expect(mentions([{ path: 'docs/x.md', text }], ownedNames([look, film]))).not.toEqual([])
  })

  test('a command that builds a layer of a kind it knows by name', () => {
    expect(LAYER_NAMES.test("const layers = [{ kind: 'stage', set }]")).toBe(true)
    expect(LAYER_NAMES.test('const layers = [{ kind: "picture", file }]')).toBe(true)
    expect(LAYER_NAMES.test('const layers = [{ kind: `frames`, folder }]')).toBe(true)
    expect(LAYER_NAMES.test("console.log('the stage is set')")).toBe(false)
  })

  test('but not words that only look similar', () => {
    expect(mentions([{ path: 'docs/x.md', text: 'a team, steadily, one night' }], ownedNames([look, film]))).toEqual([])
  })

  test('an import that climbs into another package', () => {
    const file = (text: string) => [{ path: 'engine/core/src/a.ts', text }]
    expect(escapingImports(file("import x from '../../cli/src/x'"))).toHaveLength(1)
    expect(escapingImports(file("import x from '../x'"))).toEqual([])
  })

  test('a skin that lays out its own labels, or an engine helper slipped into a compositor', () => {
    const file = (text: string) => [{ path: 'profiles/dusk/remotion/skin.tsx', text }]
    for (const guilty of [
      "import { layOutLabels, type Style } from '@wonderframe/core'",
      "import {\n  plateName,\n  layOutLabels,\n} from '@wonderframe/core'",
      "import * as core from '@wonderframe/core'",
      "export { layOutLabels } from '@wonderframe/core'",
      "const { layOutLabels } = await import('@wonderframe/core')",
    ]) {
      expect(thinkingWhileDrawing(file(guilty)), guilty).toHaveLength(1)
    }
    expect(thinkingWhileDrawing(file("import {\n  plateName,\n  type Style,\n} from '@wonderframe/core'"))).toEqual([])
    expect(thinkingWhileDrawing(file("import type { Captions } from '@wonderframe/core'"))).toEqual([])
  })

  test('a skin that borrows from a verb', () => {
    const skin = (text: string) => [{ path: 'profiles/tea/remotion/skin.tsx', text }]
    const verbs = ['profiles/tea/behaviours/stir.ts']
    for (const guilty of ["import stir from '../behaviours/stir'", "await import('../behaviours/stir.ts')"]) {
      expect(borrowedMovements(skin(guilty), verbs), guilty).toHaveLength(1)
    }
    expect(borrowedMovements(skin("import { cup } from './cup'"), verbs)).toEqual([])
  })

  test('a movement that looks at a clock, rolls dice, opens a file or loads something later', () => {
    const file = (text: string) => [{ path: 'extensions/pack-tea/stir.ts', text }]
    for (const guilty of [
      "import { readFileSync } from 'node:fs'",
      "import { random } from 'some-package'",
      'export default () => Math.random()',
      'const now = Date.now()',
      "const { x } = await import('./x')",
    ]) {
      expect(reachingMovements(file(guilty)), guilty).not.toEqual([])
    }
    expect(reachingMovements(file('import fs from "node:fs"'))).toEqual([
      'extensions/pack-tea/stir.ts reaches for node:fs',
    ])
    expect(reachingMovements(file('const { random } = Math'))).not.toEqual([])
    const innocent = "import { defineVerb } from '@wonderframe/core'\nimport { half } from './half'\n// Not the Date"
    expect(reachingMovements(file(innocent))).toEqual([])
  })

  test('a picture that looks at a clock, or is drawn with something of its own', () => {
    const file = (text: string) => [{ path: 'extensions/pack-tea/steam.tsx', text }]
    expect(reachingPictures(file('const now = performance.now()'))).toHaveLength(1)
    expect(reachingPictures(file("import { motion } from 'some-animation'"))).toHaveLength(1)
    expect(reachingPictures(file("import { Img } from 'remotion'"))).toEqual([])
    expect(reachingPictures(file("const at = 'http://x'; setInterval(draw, 40)"))).toHaveLength(1)
  })

  test('a picture that remembers the frame before, or moves by itself', () => {
    const file = (text: string) => [{ path: 'extensions/pack-tea/steam.tsx', text }]
    for (const guilty of [
      'let drawn = 0\nexport default () => null',
      'const [puffs, setPuffs] = useState(0)',
      'const seen = useRef(0)',
      "const style = { transition: 'opacity 1s' }",
      "const style = { animationName: 'drift' }",
      'const wide = window.innerWidth',
    ]) {
      expect(rememberingPictures(file(guilty)), guilty).toHaveLength(1)
    }
    const innocent = 'export default ({ frame }) => {\n  let across = frame // not the window\n  return across\n}'
    expect(rememberingPictures(file(innocent))).toEqual([])
  })

  test('a resource that reaches for a look or for somebody it never declared, and a look that reaches for one', () => {
    const pack = (folder: string, dependencies: string[] = []) =>
      ({ ...blank, layer: 'extensions', folder, name: `@wonderframe/${folder}`, dependencies }) as const
    const known = [pack('pack-tea', ['@wonderframe/pack-old-cups']), pack('pack-old-cups'), pack('pack-milk'), look]
    const importing = (path: string, module: string) =>
      foreignPython([{ path, text: `import bpy\nfrom ${module} import x\n` }], known)
    const pot = 'extensions/pack-tea/resources/pot/pot.py'
    const check = 'extensions/pack-tea/test/blender/pots.py'
    for (const module of ['look', 'look.paint', 'assets.milk.jug', 'assets.tea_time.pot']) {
      expect(importing(pot, module), module).toHaveLength(1)
      expect(importing(check, module), module).toHaveLength(1)
    }
    for (const module of ['engine', 'assets.tea.lid', 'assets.old_cups.cup.cup', '.lid', 'lookup']) {
      expect(importing(pot, module), module).toEqual([])
    }
    expect(importing('profiles/night-shift/blender/look/paint.py', 'assets.tea.pot')).toHaveLength(1)
    expect(styledResources([{ path: pot, text: 'palette.sky' }])).toHaveLength(1)
  })

  test('a resource that draws with another one it does not name', () => {
    const cup = { summary: 's', licence: 'original', parts: {}, surfaces: {}, forms: { blender: './cup.py' } }
    const definitions = new Map<string, ResourceDefinition>([
      ['extensions/pack-tea/resources/cup', cup],
      ['extensions/pack-tea/resources/pot', { ...cup, uses: ['tea/cup'] }],
      ['extensions/pack-tea/resources/tray', { ...cup, contains: { cup: { id: 'tea/cup', on: 'top' } } }],
      ['extensions/pack-tea/resources/saucer', cup],
      ['extensions/pack-tea/resources/blue-cup', { from: 'tea/cup', summary: 's', options: {} } as never],
    ])
    const importing = (folder: string, line: string) =>
      undeclaredResources([{ path: `extensions/pack-tea/resources/${folder}/x.py`, text: `${line}\n` }], definitions)
    expect(importing('saucer', 'from assets.tea.cup.cup import Cup')).toHaveLength(1)
    expect(importing('saucer', 'import assets.tea.cup')).toHaveLength(1)
    for (const [folder, line] of [
      ['pot', 'from assets.tea.cup.cup import Cup'],
      ['tray', 'from assets.tea.cup import cup'],
      ['blue-cup', 'from assets.tea.cup.cup import Cup'],
      ['saucer', 'from assets.tea.saucer.rim import rim'],
      ['saucer', 'from .rim import rim'],
      ['saucer', 'from engine import geometry'],
    ]) {
      expect(importing(folder ?? '', line ?? ''), line).toEqual([])
    }
  })

  test('but a pack may say what its own resources and their parts are called, and nobody else may', () => {
    const text = 'A tea pot'
    const resources = [{ pack: 'extensions/pack-drinks', words: ['tea'] }]
    expect(mentions([{ path: 'extensions/pack-drinks/x.json', text }], ownedNames([film]), resources)).toEqual([])
    expect(mentions([{ path: 'extensions/pack-drinks-2/x.json', text }], ['tea'], resources)).toHaveLength(1)
    expect(mentions([{ path: 'docs/x.md', text }], ['tea'], resources)).toHaveLength(1)
  })

  test('a number that somebody liked, in code, in a style or in Python', () => {
    const numbersIn = (path: string, text: string) => bareNumbers([{ path, text }])
    expect(numbersIn('a.tsx', "const x = { textShadow: '0 0 18px red', opacity: 0.45 }")).toEqual([
      'a.tsx has 18',
      'a.tsx has 0.45',
    ])
    expect(numbersIn('a.py', 'def lathe(sides: int = 96, bevel=1e-2): ...')).toEqual(['a.py has 96', 'a.py has 1e-2'])
    expect(numbersIn('a.tsx', '<svg height="100%" r={Math.max(0, x1 / 2)} /> // 7 times')).toEqual([])
    expect(numbersIn('a.py', '"""Of 3 kinds."""\nx = 0.5 * y2  # about 9')).toEqual([])
  })

  test('a colour, or code in a film, where none belongs', () => {
    expect(colours([{ path: 'a.ts', text: "fill: '#ff8800'" }])).toHaveLength(1)
    expect(codeInFilm([{ path: 'projects/tea/production.ts', text: '' }])).toHaveLength(1)
    expect(codeInFilm([{ path: 'projects/tea/resources/cup/cup.py', text: '' }])).toEqual([])
  })
})
