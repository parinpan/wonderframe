import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, realpath, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { hashOf, isMissing, linkOrCopy } from './files'
import { ProcessLock } from './process-lock'
import { WorkFolder } from './work-folder'

/** What was made, for people, and a hash of everything it was made from. */
export interface EntryId {
  readonly name: string
  readonly key: string
}

/** Files of one entry that are here and intact, under their own names in a private folder. */
export interface Held {
  readonly folder: string
  readonly names: ReadonlySet<string>
}

interface Looked extends Held {
  readonly names: Set<string>
}

/** Makes these files and publishes each in the entry's folder under its `storedName`. */
export type Make = (missing: readonly string[], folder: string) => Promise<void>

const STORED = /^(?<stem>.+)-(?<sha256>[0-9a-f]{64})(?<ext>\.[^.]*)?$/
const FILES_AT_ONCE = 16

/**
 * Files that took long to make, by what went into them. Always safe to delete.
 *
 * A stored file carries its own hash in its name: `0012-<sha256>.png`. One rename therefore publishes the file
 * and its proof together, so a half-written or damaged file can be told from a good one, and is made again.
 * Nothing here relies on the lock to be right. The lock only saves making something twice. Locks are kept on this
 * computer, so two computers sharing a cache on a network drive may make the same thing twice, but never a wrong one.
 */
export class RenderCache {
  /** What was found intact, by entry, so that looking again reads only what is new. */
  private readonly seen = new Map<string, Promise<Looked>>()

  private constructor(
    private readonly path: string,
    private readonly locks: string,
    readonly work: WorkFolder,
  ) {}

  static async open(path: string): Promise<RenderCache> {
    await mkdir(join(path, 'entries'), { recursive: true })
    return new RenderCache(path, await locksOf(path), await WorkFolder.create(join(path, 'work')))
  }

  /**
   * Returns a private folder holding each wanted file under its own name, making only what is missing.
   * The folder stays whole even if the cache is emptied meanwhile.
   */
  async fill(id: EntryId, wanted: readonly string[], make: Make): Promise<string> {
    const view = await this.work.folder('view')
    let missing = await this.collect(id, wanted, view)
    if (missing.length === 0) return view

    const lock = await ProcessLock.take(join(this.locks, `${fileName(id)}.lock`), () =>
      console.log(`waiting: another command is making ${id.name}`),
    )
    try {
      missing = await this.collect(id, missing, view)
      if (missing.length === 0) return view
      const folder = this.folderOf(id)
      await mkdir(folder, { recursive: true })
      await make(missing, folder)
      const stillMissing = await this.collect(id, missing, view)
      if (stillMissing.length > 0) throw new Error(`${id.name} was made without ${stillMissing.join(', ')}`)
      return view
    } finally {
      lock.release()
    }
  }

  /** The same folder if every wanted file is already here and intact. Makes nothing, and waits for nobody. */
  async find(id: EntryId, wanted: readonly string[]): Promise<string | undefined> {
    const { folder, names } = await this.look(id)
    if (!wanted.every((name) => names.has(name))) return undefined
    await this.use(id)
    return folder
  }

  /** Whatever is here of an entry, even half of it. Not counted as use, so that looking keeps nothing from being trimmed. */
  look(id: EntryId): Promise<Held> {
    const nothing = async () => ({ folder: await this.work.folder('look'), names: new Set<string>() })
    // One at a time, so that two never put the same file in one folder.
    const before = this.seen.get(fileName(id))?.catch(nothing) ?? nothing()
    const held = before.then((found) => this.lookFurther(id, found))
    this.seen.set(fileName(id), held)
    return held
  }

  private async lookFurther(id: EntryId, held: Looked): Promise<Looked> {
    const stored = await this.stored(id)
    const unseen = [...stored.keys()].filter((name) => !held.names.has(name))
    const missing = new Set(await this.linkAll(id, stored, unseen, held.folder))
    for (const name of unseen) if (!missing.has(name)) held.names.add(name)
    return held
  }

  /** Every key that something was kept under, the last used first. */
  async keysOf(name: string): Promise<string[]> {
    const entries = join(this.path, 'entries')
    const keys = (await readdir(entries))
      .filter((entry) => entry.startsWith(`${name}-`))
      .map((entry) => entry.slice(name.length + 1))
      .filter((key) => !key.includes('-'))
    // One may be trimmed between the listing and the look, by another command: then it is not there.
    const used = await Promise.all(
      keys.map(async (key) => {
        const found = await stat(join(entries, `${name}-${key}`)).catch((error: unknown) => {
          if (isMissing(error)) return undefined
          throw error
        })
        return found ? [{ key, ms: found.mtimeMs }] : []
      }),
    )
    return used
      .flat()
      .sort((one, other) => other.ms - one.ms)
      .map(({ key }) => key)
  }

  /** Publishes one file in an entry's folder, all at once. For makers written in TypeScript. */
  async publish(folder: string, name: string, contents: Uint8Array | string): Promise<void> {
    const partial = join(this.work.path, randomUUID())
    await writeFile(partial, contents)
    await rename(partial, join(folder, storedName(name, await hashOf(partial))))
  }

  /** Drops what was used longest ago until this many bytes are left. Never what is being made. */
  async trim(keepBytes: number): Promise<Trimmed> {
    return trimTogether([this.path], keepBytes)
  }

  /** Links every wanted file that is here and intact into the view. Returns the rest. */
  private async collect(id: EntryId, wanted: readonly string[], view: string): Promise<string[]> {
    const stored = await this.stored(id)
    if (stored.size > 0) await this.use(id)
    return this.linkAll(id, stored, wanted, view)
  }

  /** What was used last is trimmed last. It may be gone already. */
  private async use(id: EntryId): Promise<void> {
    await utimes(this.folderOf(id), new Date(), new Date()).catch(() => undefined)
  }

  /** Every file of an entry by its own name. There may be several of one, if two computers made it. */
  private async stored(id: EntryId): Promise<Map<string, string[]>> {
    const stored = new Map<string, string[]>()
    for (const file of await readdir(this.folderOf(id)).catch(() => [])) {
      const { stem, ext = '' } = STORED.exec(file)?.groups ?? {}
      if (stem) stored.set(stem + ext, [...(stored.get(stem + ext) ?? []), file])
    }
    return stored
  }

  /** Returns those that are not there, or not intact. */
  private async linkAll(
    id: EntryId,
    stored: ReadonlyMap<string, readonly string[]>,
    wanted: readonly string[],
    view: string,
  ): Promise<string[]> {
    const folder = this.folderOf(id)
    const missing: string[] = []
    for (let start = 0; start < wanted.length; start += FILES_AT_ONCE) {
      const some = wanted.slice(start, start + FILES_AT_ONCE)
      const found = await Promise.all(
        some.map((name) => this.linkIntact(folder, stored.get(name) ?? [], join(view, name))),
      )
      missing.push(...some.filter((_, index) => !found[index]))
    }
    return missing
  }

  private async linkIntact(folder: string, candidates: readonly string[], to: string): Promise<boolean> {
    for (const file of candidates) {
      const from = join(folder, file)
      try {
        // Linked first and checked after, so it cannot be swept away or swapped in between.
        await linkOrCopy(from, to)
      } catch (error) {
        if (isMissing(error)) continue
        throw error
      }
      if ((await hashOf(to)) === STORED.exec(file)?.groups?.sha256) return true
      console.log(`damaged, so it will be made again: ${from}`)
      await Promise.all([rm(to, { force: true }), rm(from, { force: true })])
    }
    return false
  }

  private folderOf(id: EntryId): string {
    return join(this.path, 'entries', fileName(id))
  }
}

/** One thing kept in a cache: its folder, its size, and when it was last used. */
export interface Weighed {
  readonly cache: string
  readonly name: string
  readonly bytes: number
  readonly usedMs: number
}

/** What a trim did. Entries being made were left, whatever their age. */
export interface Trimmed {
  readonly freedBytes: number
  readonly keptBytes: number
  readonly removed: number
  readonly busy: number
}

/** Everything a cache keeps that can be made again. Nothing, where there is no cache. */
export async function entriesOf(cache: string): Promise<Weighed[]> {
  const found = await readdir(join(cache, 'entries'), { withFileTypes: true }).catch(() => [])
  const weighed = await Promise.all(found.filter((entry) => entry.isDirectory()).map(({ name }) => weigh(cache, name)))
  return weighed.filter((entry) => entry !== undefined)
}

/**
 * Drops what was used longest ago, in all of these caches together, until this many bytes are left. Never what is being
 * made: another command could be writing it.
 */
export async function trimTogether(caches: readonly string[], keepBytes: number): Promise<Trimmed> {
  const entries = (await Promise.all(caches.map(entriesOf))).flat().sort((one, other) => one.usedMs - other.usedMs)
  const holding = [...new Set(entries.map(({ cache }) => cache))]
  const locks = new Map(await Promise.all(holding.map(async (cache) => [cache, await locksOf(cache)] as const)))
  let total = entries.reduce((sum, { bytes }) => sum + bytes, 0)
  let [freedBytes, removed, busy] = [0, 0, 0]
  for (const { cache, name, bytes } of entries) {
    if (total <= keepBytes) break
    const lock = ProcessLock.try(join(locks.get(cache) ?? '', `${name}.lock`))
    if (!lock) {
      busy += 1
      continue
    }
    try {
      await rm(join(cache, 'entries', name), { recursive: true, force: true })
    } finally {
      lock.release()
    }
    total -= bytes
    freedBytes += bytes
    removed += 1
  }
  return { freedBytes, keptBytes: total, removed, busy }
}

/** Gone already, if another command trimmed it meanwhile. */
async function weigh(cache: string, name: string): Promise<Weighed | undefined> {
  const folder = join(cache, 'entries', name)
  try {
    const files = await readdir(folder)
    const sizes = await Promise.all(files.map(async (file) => (await stat(join(folder, file))).size))
    return { cache, name, bytes: sizes.reduce((sum, size) => sum + size, 0), usedMs: (await stat(folder)).mtimeMs }
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
}

/** Kept on this computer, by where the cache really is, so that every command that uses it finds the same locks. */
/** Where the locks of this folder are kept, whoever asks: found by its real path. */
export async function locksOf(cache: string): Promise<string> {
  const locks = join(tmpdir(), 'wonderframe-locks', hashOfText(await realpath(cache)))
  await mkdir(locks, { recursive: true })
  return locks
}

function storedName(name: string, sha256: string): string {
  const { name: stem, ext } = parse(name)
  return `${stem}-${sha256}${ext}`
}

function fileName({ name, key }: EntryId): string {
  return `${name}-${key}`
}

function hashOfText(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}
