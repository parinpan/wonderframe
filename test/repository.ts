import { access, readdir, readFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { z } from 'zod'

export const ROOT = resolve(import.meta.dirname, '..')

export const LAYERS = ['engine', 'extensions', 'profiles', 'projects'] as const
export type Layer = (typeof LAYERS)[number]

const ManifestSchema = z.object({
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

/** Projects still in production. A finished one may keep the tools that made it, and has no `project.ts`. */
export async function livingProjects(all: readonly Package[]): Promise<string[]> {
  const living: string[] = []
  for (const { layer, folder } of all) {
    if (layer === 'projects' && (await exists(join(ROOT, layer, folder, 'project.ts')))) living.push(folder)
  }
  return living
}

export function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  )
}

async function readPackage(layer: Layer, folder: string): Promise<Package> {
  const text = await readFile(join(ROOT, layer, folder, 'package.json'), 'utf8')
  const { name, keywords, dependencies, devDependencies } = ManifestSchema.parse(JSON.parse(text))
  return { layer, folder, name, keywords, dependencies: Object.keys({ ...dependencies, ...devDependencies }) }
}

const NOT_OURS = /(^|\/)(node_modules|__pycache__|plates|\.git|\.ruff_cache)(\/|$)/

/** Every file under these places whose path matches. A place may be a single file. */
export async function textFiles(places: readonly string[], matching: RegExp): Promise<TextFile[]> {
  const found = places.map(async (place) => {
    const path = join(ROOT, place)
    const names = await readdir(path, { recursive: true, withFileTypes: true }).catch(() => undefined)
    if (!names) return [path]
    return names.filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name))
  })
  const paths = (await Promise.all(found))
    .flat()
    .map((path) => relative(ROOT, path))
    .filter((path) => matching.test(path) && !NOT_OURS.test(path))
  return Promise.all(paths.map(async (path) => ({ path, text: await readFile(join(ROOT, path), 'utf8') })))
}
