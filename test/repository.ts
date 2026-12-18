import { access, readdir, readFile } from 'node:fs/promises'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { type Additions, AdditionsSchema, FinishedSchema, type ProjectChoices, ProjectSchema } from '@wonderframe/core'
import { z } from 'zod'

export const ROOT = resolve(import.meta.dirname, '..')

export const LAYERS = ['engine', 'extensions', 'profiles', 'projects'] as const
export type Layer = (typeof LAYERS)[number]

const PackageSchema = z.object({
  name: z.string(),
  description: z.string().min(1),
  keywords: z.array(z.string()).default([]),
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
})

export interface Package {
  readonly layer: Layer
  readonly folder: string
  readonly name: string
  /** Names that belong only to this package, such as its characters. */
  readonly keywords: readonly string[]
  readonly dependencies: readonly string[]
}

export interface TextFile {
  /** From the root of the repository. */
  readonly path: string
  readonly text: string
}

export async function packages(): Promise<Package[]> {
  const found = LAYERS.map(async (layer) => {
    const entries = await readdir(join(ROOT, layer), { withFileTypes: true })
    const folders = entries.filter((entry) => entry.isDirectory()).map(({ name }) => name)
    return Promise.all(folders.map((folder) => readPackage(layer, folder)))
  })
  return (await Promise.all(found)).flat()
}

/** Projects still in production. A finished one may keep the tools that made it, and its `project.json` is a record. */
export async function livingProjects(all: readonly Package[]): Promise<string[]> {
  const living: string[] = []
  for (const { layer, folder } of all) {
    const choices = join(ROOT, layer, folder, 'project.json')
    if (layer === 'projects' && (await exists(choices)) && !isRecord(await readJson(choices))) living.push(folder)
  }
  return living
}

/** What a finished project's `project.json` is: what it was, not what it chooses. */
function isRecord(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'status' in data && data.status === 'finished'
}

/** Films that a profile keeps to show and measure what it has, as `profile/film`. */
export async function profileFilms(all: readonly Package[]): Promise<string[]> {
  const found = all
    .filter(({ layer }) => layer === 'profiles')
    .map(async ({ folder }) => {
      const films = await readdir(join(ROOT, 'profiles', folder, 'films')).catch(() => [])
      return films.filter((film) => !film.startsWith('.')).map((film) => `${folder}/${film}`)
    })
  return (await Promise.all(found)).flat()
}

export function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  )
}

async function readPackage(layer: Layer, folder: string): Promise<Package> {
  const choices = join(ROOT, layer, folder, 'project.json')
  const data = layer === 'projects' && (await exists(choices)) ? await readJson(choices) : undefined
  if (data !== undefined && !isRecord(data)) return film(ProjectSchema.parse(data))
  // A finished project's own names are in its record. It may still be a package, until its engine is removed.
  const record = data === undefined ? undefined : FinishedSchema.parse(data)
  const manifest = join(ROOT, layer, folder, 'package.json')
  if (record && !(await exists(manifest)))
    return { layer, folder, name: `@wonderframe/project-${folder}`, keywords: record.keywords, dependencies: [] }
  const { name, keywords, dependencies, devDependencies } = PackageSchema.parse(await readJson(manifest))
  // Both, while both exist, so that a name added to either is kept out of shared code.
  const own = record ? [...new Set([...record.keywords, ...keywords])] : keywords
  return { layer, folder, name, keywords: own, dependencies: Object.keys({ ...dependencies, ...devDependencies }) }
}

/** A film is data, so what it depends on is what it chose. */
function film({
  id,
  keywords,
  profile,
  format,
  renderers,
  compositor,
  narrator,
  reviews,
  workflow,
  packs,
}: ProjectChoices): Package {
  const dependencies = [
    `profile-${profile}`,
    `formats-${format.split('/')[0]}`,
    ...renderers.map((name) => `renderer-${name}`),
    `compositor-${compositor}`,
    ...(narrator === null ? [] : [`narrator-${narrator}`]),
    ...reviews.map((name) => `review-${name}`),
    ...(workflow === undefined ? [] : [`workflow-${workflow}`]),
    ...packs.map((name) => `pack-${name}`),
  ]
  return {
    layer: 'projects',
    folder: id,
    name: `@wonderframe/project-${id}`,
    keywords,
    dependencies: dependencies.map((name) => `@wonderframe/${name}`),
  }
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'))
}

const NOT_OURS = /(^|\/)(node_modules|__pycache__|plates|\.git|\.ruff_cache)(\/|$)/
/** Only what was installed. Code that a film hides in its plates or caches is still its code. */
export const INSTALLED = /(^|\/)(node_modules|\.git)(\/|$)/

/** Every file under these places whose path matches, apart from what is not ours. A place may be a single file. */
export async function textFiles(
  places: readonly string[],
  matching: RegExp,
  skipping: RegExp = NOT_OURS,
): Promise<TextFile[]> {
  const found = places.map(async (place) => {
    const path = join(ROOT, place)
    const names = await readdir(path, { recursive: true, withFileTypes: true }).catch(() => undefined)
    if (!names) return [path]
    return names.filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name))
  })
  const paths = (await Promise.all(found))
    .flat()
    .map((path) => relative(ROOT, path))
    .filter((path) => matching.test(path) && !skipping.test(path))
  return Promise.all(paths.map(async (path) => ({ path, text: await readFile(join(ROOT, path), 'utf8') })))
}

const AddingSchema = z.looseObject({ wonderframe: AdditionsSchema.optional(), adds: AdditionsSchema.optional() })

/** Every file listed as a verb, a curve or a kind of layer, and every file of ours that those import. */
export function movementFiles(all: readonly Package[]): Promise<TextFile[]> {
  return listedFiles(all, ({ verbs, curves, layers }) => Object.values({ ...curves, ...verbs, ...layers }))
}

/** The same, for whatever plays a source in a compositor. */
export function playerFiles(all: readonly Package[]): Promise<TextFile[]> {
  return listedFiles(all, ({ players = {} }) => Object.values(players).flatMap((files) => Object.values(files)))
}

async function listedFiles(
  all: readonly Package[],
  listedIn: (adds: Additions) => readonly string[],
): Promise<TextFile[]> {
  const found = new Map<string, string>()
  const follow = async (path: string): Promise<void> => {
    if (found.has(path)) return
    const text = await readFile(path, 'utf8')
    found.set(path, text)
    for (const [, near = ''] of text.matchAll(/from ['"](\.[^'"]*)['"]/g)) {
      const file = join(dirname(path), near)
      for (const each of [file, `${file}.ts`, `${file}.tsx`])
        if (extname(each) !== '' && (await exists(each))) await follow(each)
    }
  }
  for (const { layer, folder } of all) {
    const home = join(ROOT, layer, folder)
    for (const manifest of ['package.json', 'project.json']) {
      if (!(await exists(join(home, manifest)))) continue
      const { wonderframe, adds } = AddingSchema.parse(await readJson(join(home, manifest)))
      for (const file of listedIn(wonderframe ?? adds ?? {})) await follow(join(home, file))
    }
  }
  return [...found].map(([path, text]) => ({ path: relative(ROOT, path), text }))
}
