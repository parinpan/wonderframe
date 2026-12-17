import { readFile, realpath } from 'node:fs/promises'
import { createRequire, findPackageJSON } from 'node:module'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * `import x from 'a'`, `import 'a'`, `export x from 'a'`, `import('a')`, `require('a')` and
 * `new URL('a', import.meta.url)`, but nothing that is only about types. A bundler follows each of them.
 */
const IMPORT =
  /(?:^[ \t]*(?:import|export)\b(?!\s+type\b)(?:[\w$\s{},*]*?\bfrom)?\s*|(?<![.\w$])(?:import|require)\(\s*|\bnew\s+URL\(\s*(?=['"][^'"\n]+['"]\s*,\s*import\.meta\.url\b))['"]([^'"\n]+)['"]/gm
/** Text in quotes is kept, so that an address in one is not taken for a comment. */
const QUOTED_OR_COMMENT = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/.*/g
/** What a style sheet brings in: typefaces, pictures and other sheets. */
const CSS_FILE = /(?:url\(\s*|@import\s+)['"]?([^'")\s]+)['"]?/g
const TYPEFACE = /@font-face\s*\{[^}]*?font-family:\s*['"]?([^'";]+)['"]?/g
/** Part of the sheet itself, or on the internet, which a render never reaches. */
const ELSEWHERE = /^(data:|https?:|#)/
const ENDINGS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
/**
 * Drawing code may take only types from the engine, and a few helpers that cannot change a picture, which a test of the
 * repository sees to. Following them would make every edit to the engine look like another film.
 */
const ENGINE = /^@wonderframe\/(core|standard|cache)$/
const OURS = '@wonderframe/'
const SHEET = /\.css$/
const CODE = /\.tsx?$/
const PACKAGES = 'node_modules'

/** What a page is made from. */
export interface BrowserSources {
  /** Every file of ours, and every typeface or sheet of anybody's. */
  readonly files: ReadonlySet<string>
  /** Code of others, by name, with its exact version. */
  readonly packages: Readonly<Record<string, string>>
  /** Families that come with it. Any other is looked for on the computer. */
  readonly typefaces: ReadonlySet<string>
}

/**
 * Follows imports from these files as a bundler would. Another package's code is known by its version, and is not read;
 * its style sheets are, because a typeface is part of the picture.
 */
export async function sourcesOf(entries: readonly string[]): Promise<BrowserSources> {
  const files = new Set<string>()
  const packages: Record<string, string> = {}
  const typefaces = new Set<string>()
  const waiting = await Promise.all(entries.map((entry) => realpath(entry)))
  for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
    if (files.has(file)) continue
    files.add(file)
    const found = await insideOf(file)
    for (const family of found.typefaces ?? []) typefaces.add(family)
    for (const { name, version } of found.packages ?? []) packages[name] = version
    waiting.push(...found.files)
  }
  return { files, packages, typefaces }
}

/** What one file brings in. */
interface Inside {
  readonly files: readonly string[]
  readonly packages?: readonly Installed[]
  readonly typefaces?: readonly string[]
}

async function insideOf(file: string): Promise<Inside> {
  if (SHEET.test(file)) return inSheet(await readFile(file, 'utf8'), dirname(file))
  if (!CODE.test(file)) return { files: [] }
  const found = await Promise.all(importsIn(await readFile(file, 'utf8')).map((name) => follow(name, file)))
  return {
    files: found.flatMap((each) => each.file ?? []),
    packages: found.flatMap((each) => each.package ?? []),
  }
}

function inSheet(text: string, folder: string): Inside {
  const names = [...text.matchAll(CSS_FILE)].map(([, name = '']) => name).filter((name) => !ELSEWHERE.test(name))
  return {
    files: names.map((name) => join(folder, name.replace(/[?#].*$/, ''))),
    typefaces: [...text.matchAll(TYPEFACE)].map(([, family = '']) => family.trim()),
  }
}

/** The names that a module imports while it runs. */
export function importsIn(text: string): string[] {
  const code = text.replace(QUOTED_OR_COMMENT, (found) => (found.startsWith('/') ? ' ' : found))
  return [...code.matchAll(IMPORT)].map(([, name = '']) => name)
}

interface Found {
  /** Somewhere to look further. */
  readonly file?: string
  readonly package?: Installed
}

async function follow(name: string, from: string): Promise<Found> {
  if (name.startsWith('node:') || ENGINE.test(name)) return {}
  if (name.startsWith('.') || isAbsolute(name)) return { file: await fileAt(resolve(dirname(from), name), from) }
  const find = async () => realpath(createRequire(from).resolve(name))
  if (name.startsWith(OURS)) return { file: await find() }
  // Some packages can be found only by a bundler. Their version says enough.
  const file = await find().catch(() => '')
  return { package: await installed(name, from), ...(SHEET.test(file) ? { file } : {}) }
}

interface Installed {
  readonly name: string
  readonly version: string
}

/** Which version of a package a file would get. */
export async function installed(name: string, from: string): Promise<Installed> {
  const manifest = manifestOf(name, from)
  if (!manifest) throw new Error(`${from} uses "${name}", which is not installed`)
  const { name: its, version }: Installed = JSON.parse(await readFile(manifest, 'utf8'))
  return { name: its, version }
}

/** Node throws when there is no such package, and returns nothing when the package has no manifest. */
function manifestOf(name: string, from: string): string | undefined {
  try {
    return findPackageJSON(name, pathToFileURL(from))
  } catch {
    return undefined
  }
}

async function fileAt(path: string, from: string): Promise<string> {
  for (const ending of ENDINGS) {
    const file = `${path}${ending}`
    const isFile = await readFile(file).then(
      () => true,
      () => false,
    )
    if (isFile) return realpath(file)
  }
  throw new Error(`${from} imports ${path}, which is not there`)
}

/** Where a file is from the repository, or inside which package. It is the same wherever either of them is. */
export function nameOf(file: string, root: string): string {
  const inPackage = file.lastIndexOf(`/${PACKAGES}/`)
  if (inPackage >= 0) return file.slice(inPackage + 1)
  return file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file
}
