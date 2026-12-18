import { readdir, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { entriesOf, trimTogether } from '@wonderframe/cache'
import type { Workspace } from './workspace'

/** What every cache keeps by itself: what can be made again, and the folder that commands work in. */
const MADE_AGAIN = 'entries'
const WORKING = 'work'
const UNITS = { KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 } as const

interface Held {
  /** The film it belongs to, as `wf` calls it. */
  readonly film: string
  readonly cache: string
  readonly madeAgainBytes: number
  /** Stills, shots saved to open, and whatever else a person asked for. Never trimmed. */
  readonly keptBytes: number
}

/**
 * How much each film's cache holds, or, with `keep`, trims what can be made again in all of them together until no more
 * than that is left. With a film, only its own.
 */
export async function cacheCommand(id: string | undefined, keep: string | undefined, where: Workspace): Promise<void> {
  // An id becomes part of a path, so it is checked like any other film's first.
  if (id) where.shelfOf(id)
  const caches = id ? [where.cacheOf(id)] : await cachesIn(where)
  if (keep !== undefined) {
    const { freedBytes, keptBytes, removed, busy } = await trimTogether(caches, bytesFrom(keep))
    console.log(
      `removed ${removed}, freeing ${sizeOf(freedBytes)}; ${sizeOf(keptBytes)} that can be made again is left`,
    )
    if (busy > 0) console.log(`${busy} being made by another command were left alone`)
    return
  }
  const held = await Promise.all(caches.map((cache) => weigh(cache, where)))
  for (const { film, madeAgainBytes, keptBytes } of held) {
    console.log(`${film}: ${sizeOf(madeAgainBytes)} can be made again, and ${sizeOf(keptBytes)} more is kept`)
  }
  const total = held.reduce((sum, { madeAgainBytes }) => sum + madeAgainBytes, 0)
  console.log(`in all, ${sizeOf(total)} can be made again; wf cache --keep=20GB keeps the most recently used`)
}

/**
 * A film's cache, and a profile's films' one level deeper, even where a project has the profile's name. Also those of
 * films that are gone.
 */
async function cachesIn(where: Workspace): Promise<string[]> {
  const top = where.cacheOf('')
  const found: string[] = []
  for (const name of await foldersIn(top)) {
    const folder = join(top, name)
    if (await isCache(folder)) found.push(folder)
    for (const film of await foldersIn(folder)) if (await isCache(join(folder, film))) found.push(join(folder, film))
  }
  return found.sort()
}

async function weigh(cache: string, where: Workspace): Promise<Held> {
  const madeAgainBytes = (await entriesOf(cache)).reduce((sum, { bytes }) => sum + bytes, 0)
  let keptBytes = 0
  for (const entry of await readdir(cache, { withFileTypes: true }).catch(() => [])) {
    const path = join(cache, entry.name)
    // Another film's cache inside this one is counted as that film's.
    if (entry.name !== MADE_AGAIN && entry.name !== WORKING && !(await isCache(path)))
      keptBytes += await sizeOfPath(path)
  }
  return { film: relative(where.cacheOf(''), cache), cache, madeAgainBytes, keptBytes }
}

async function sizeOfPath(path: string): Promise<number> {
  const found = await stat(path).catch(() => undefined)
  if (!found?.isDirectory()) return found?.size ?? 0
  const sizes = await Promise.all((await readdir(path)).map((name) => sizeOfPath(join(path, name))))
  return sizes.reduce((sum, size) => sum + size, 0)
}

async function isCache(folder: string): Promise<boolean> {
  return (await stat(join(folder, MADE_AGAIN)).catch(() => undefined))?.isDirectory() ?? false
}

async function foldersIn(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  return entries.filter((entry) => entry.isDirectory()).map(({ name }) => name)
}

/** `20GB`, `500MB` or `1.5TB`, in powers of ten as disks are sold. A size without its unit is refused. */
export function bytesFrom(text: string): number {
  const { number, unit } = /^(?<number>\d+(\.\d+)?)\s*(?<unit>KB|MB|GB|TB)$/i.exec(text.trim())?.groups ?? {}
  if (number === undefined || unit === undefined) throw new Error(`"${text}" is not a size; try --keep=20GB`)
  return Number(number) * UNITS[unit.toUpperCase() as keyof typeof UNITS]
}

export function sizeOf(bytes: number): string {
  const [unit, size] = Object.entries(UNITS).findLast(([, each]) => bytes >= each) ?? ['bytes', 1]
  return `${(bytes / size).toFixed(unit === 'bytes' ? 0 : 1)} ${unit}`
}
