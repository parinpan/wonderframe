import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetLibrary, finishedProjects, Installed, ProjectFolder, workspace } from '@wonderframe/cli'
import { type Profile, ProfileSchema } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { exists, LAYERS, livingProjects, movementFiles, packages, playerFiles, ROOT, textFiles } from './repository'
import {
  codeInFilm,
  colours,
  escapingImports,
  forbiddenDependencies,
  foreignPython,
  loops,
  mentions,
  ownedNames,
  reachingMovements,
  reachingPictures,
  rememberingPictures,
  styledAssets,
  thinkingWhileDrawing,
} from './rules'

const all = await packages()
const projects = all.filter(({ layer }) => layer === 'projects')
const CODE = /\.([cm]?[jt]sx?|py|sh)$/
/** A profile could hold its skin anywhere. */
const DRAWING = /^(extensions\/(compositor|renderer)-|profiles\/).*\.tsx?$/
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
const open = (id: string) => new Installed(workspace).open(new ProjectFolder(id))

describe('dependencies point one way', () => {
  test('between packages, and never in a circle', () => {
    expect(forbiddenDependencies(all)).toEqual([])
    expect(loops(all)).toEqual([])
  })

  test('and nothing climbs out of its package', async () => {
    expect(escapingImports(await textFiles(LAYERS, /\.tsx?$/))).toEqual([])
  })

  test('in Python too', async () => {
    const packs = await Promise.all(living.map(async (id) => (await open(id)).assets.map((pack) => pack.id)))
    const looks = (await textFiles(['profiles'], /\/blender\/\w+\/__init__\.py$/)).map(
      ({ path }) => path.split('/').at(-2) ?? '',
    )
    const files = await textFiles(['profiles', ...living.map((id) => `projects/${id}/assets`)], /\.py$/)
    expect(files.length).toBeGreaterThan(0)
    expect(foreignPython(files, new Set(['engine', ...packs.flat(), ...looks]))).toEqual([])
  })
})

test('the engine works out every value, and what draws only plays them', async () => {
  const drawing = (await textFiles(['extensions', 'profiles'], DRAWING)).filter(({ path }) => !path.includes('/test/'))
  expect(drawing.length).toBeGreaterThan(8)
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

describe('shared code and documents belong to no film and no look', () => {
  test('they name no project and no profile', async () => {
    const files = (await textFiles(SHARED_WORDS, READABLE)).filter(({ path }) => !WRITTEN_BY_OTHERS.test(path))
    expect(files.length).toBeGreaterThan(80)
    expect(mentions(files, ownedNames(all))).toEqual([])
  })

  test('they choose no colour', async () => {
    const sources = (await textFiles(SHARED_CODE, CODE)).filter(({ path }) => !path.includes('/test/'))
    expect(colours(sources)).toEqual([])
  })

  test('every project is in production or declares its finished work', async () => {
    const projects = all.filter(({ layer }) => layer === 'projects').map(({ folder }) => folder)
    const finished = await finishedProjects(join(ROOT, 'projects'))
    expect(projects.filter((id) => living.includes(id) === finished.includes(id))).toEqual([])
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

  test.each(profiles.map(({ name, folder }) => [folder, name]))('%s states everything itself', async (folder, name) => {
    const { default: profile } = (await import(name)) as { default: Profile }
    expect(ProfileSchema.parse(profile).id).toBe(folder)
    expect(await exists(join(ROOT, 'profiles', folder, 'CLAUDE.md'))).toBe(true)
  })
})

describe('every project', () => {
  test.each(projects.map(({ folder }) => [folder]))('%s has its own instructions', async (folder) => {
    expect(await exists(join(ROOT, 'projects', folder, 'CLAUDE.md'))).toBe(true)
  })

  test.each(living.map((id) => [id]))('%s makes every choice, and its assets are described as they are', async (id) => {
    const { assets } = await open(id)
    expect((await new AssetLibrary(assets).read()).all.length).toBeGreaterThan(0)
  })

  test.each(living.map((id) => [id]))('%s is data, and lets its profile choose how it looks', async (id) => {
    expect(codeInFilm(await textFiles([`projects/${id}`], CODE))).toEqual([])
    expect(styledAssets(await textFiles([`projects/${id}/assets`], CODE))).toEqual([])
  })
})

describe('these rules notice what they are for', () => {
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

  test('an asset that reaches for a look', () => {
    const file = {
      path: 'projects/tea/assets/blender/tea_assets/cup.py',
      text: 'from engine import geometry\nfrom dusk import palette\n',
    }
    expect(foreignPython([file], new Set(['engine', 'dusk', 'tea_assets']))).toEqual([expect.stringContaining('dusk')])
    expect(styledAssets([file])).toHaveLength(1)
  })

  test('a colour, or code in a film, where none belongs', () => {
    expect(colours([{ path: 'a.ts', text: "fill: '#ff8800'" }])).toHaveLength(1)
    expect(codeInFilm([{ path: 'projects/tea/production.ts', text: '' }])).toHaveLength(1)
    expect(codeInFilm([{ path: 'projects/tea/assets/blender/tea_assets/cup.py', text: '' }])).toEqual([])
  })
})
