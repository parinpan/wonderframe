import { createHash } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { MadeFrom } from '@wonderframe/core'
import { installed, nameOf, sourcesOf } from './browser-sources'
import { installedTypeface } from './typeface-files'

/**
 * Our half outside the browser that decides what it is given, read as it is. Following its imports would bring in the
 * preview's window and this file, and every edit to them would stop every film.
 */
export const OUTSIDE = ['index.ts', 'compositor.ts', 'run.ts', 'serving.ts']
/** What it imports that no final is made with. A test sees that nothing else is left out. */
export const BESIDE = ['live-window.ts', 'made-from.ts', 'browser-sources.ts', 'typeface-files.ts']
/** The half inside the browser, and how Remotion is set up, followed as a bundler would. */
export const INSIDE = ['film.tsx', '../remotion.config.ts']
const at = (names: readonly string[]) => names.map((name) => resolve(import.meta.dirname, name))

const MANIFEST = resolve(import.meta.dirname, '../package.json')

interface Parts {
  /** The repository. */
  readonly root: string
  readonly skin: string
  /** Files of the players that the film needs, besides our own. */
  readonly players: readonly string[]
  readonly family: string
}

/** All that decides how a film is put together, besides the film. */
export async function filmMadeFrom({ root, skin, players, family }: Parts): Promise<MadeFrom> {
  const { files, packages, typefaces } = await sourcesOf([...at(INSIDE), skin, ...players])
  const outside = await Promise.all(at(OUTSIDE).map((file) => realpath(file)))
  const needed = [...new Set([...outside, ...files]), ...(typefaces.has(family) ? [] : await installedTypeface(family))]
  const hashed = needed.sort().map(async (file) => [nameOf(file, root), await hashOf(file)] as const)
  const tools = { ...(await ownPackages()), ...packages }
  return { told: null, files: Object.fromEntries(await Promise.all(hashed)), tools }
}

/** What we are built on, some of which no file imports by name, such as what starts the browser. */
async function ownPackages(): Promise<Record<string, string>> {
  const { dependencies }: { dependencies: Record<string, string> } = JSON.parse(await readFile(MANIFEST, 'utf8'))
  const names = Object.keys(dependencies).filter((name) => !name.startsWith('@wonderframe/'))
  const found = await Promise.all(names.map((name) => installed(name, MANIFEST)))
  return Object.fromEntries(found.map(({ name, version }) => [name, version]))
}

async function hashOf(file: string): Promise<string> {
  return createHash('sha256')
    .update(await readFile(file))
    .digest('hex')
}
