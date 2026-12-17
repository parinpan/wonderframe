import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { lookUp } from '@wonderframe/core'
import { z } from 'zod'
import { readData } from './data-file'
import { exists } from './exists'
import { writeWhole } from './write-whole'

const LOCK = 'production.lock.json'
const HashSchema = z.string().regex(/^[0-9a-f]{64}$/)

const LayerLockSchema = z.strictObject({
  /** What it shows, and every value in it on every frame. */
  plan: HashSchema,
  /** How it is drawn: its part of the look, and how carefully. Null for a picture that is there already. */
  look: HashSchema.nullable(),
  /** Every file it is made from, taken together. They are listed once, for the whole film. */
  files: HashSchema,
})

/**
 * Exactly what a film is made from. `project.json` says what was chosen, and this says what that came to. Hashes decide
 * whether it is still the same film. The versions of packages are there for people, and to notice one that was not
 * raised.
 */
const FilmLockSchema = z.strictObject({
  film: z.string(),
  shots: z.record(
    z.string(),
    z.strictObject({
      /** When it starts and ends, its words, its voice, and how its layers lie over each other. */
      words: HashSchema,
      layers: z.record(z.string(), LayerLockSchema),
    }),
  ),
  finish: z.strictObject({
    /** Type, colours, volume, format and length. */
    style: HashSchema,
    files: HashSchema,
  }),
  files: z.record(z.string(), HashSchema),
  tools: z.record(z.string(), z.string()),
  resources: z.record(z.string(), z.strictObject({ version: z.string().nullable(), sha256: HashSchema })),
  packages: z.record(z.string(), z.string()),
})

export type FilmLock = z.infer<typeof FilmLockSchema>
export type LayerLock = z.infer<typeof LayerLockSchema>

/** What a film is made from now, with what people need to know where it went wrong. */
export interface FilmState extends FilmLock {
  /** By `shot/layer`, and `finish` for what puts the film together: the files that each is made from. */
  readonly users: Readonly<Record<string, readonly string[]>>
}

/** The lock of one film, in its folder. */
export class LockFile {
  readonly path: string

  constructor(folder: string) {
    this.path = join(folder, LOCK)
  }

  /** Nothing if there is none. One that cannot be read says so, and that `wf lock` replaces it. */
  async read(): Promise<FilmLock | undefined> {
    if (!(await exists(this.path))) return undefined
    return readData(this.path, FilmLockSchema).catch((error: unknown) => {
      throw new Error(`the lock cannot be read, so nothing can be held to it; wf lock writes a new one\n${error}`)
    })
  }

  /** Of the file itself, so that anyone can check it. */
  async sha256(): Promise<string> {
    return hashOfBytes(await readFile(this.path))
  }

  /** Why this may not be locked, in plain words. */
  objections(locked: FilmLock | undefined, state: FilmState): string[] {
    return Object.entries(locked?.resources ?? {}).flatMap(([id, { version, sha256 }]) => {
      const now = lookUp(state.resources, id)
      // A film's own things have no version, because nobody else depends on them.
      if (!now || now.sha256 === sha256 || now.version === null || now.version !== version) return []
      const [owner] = id.split('/')
      return [`${id} changed, and ${owner} is still ${version}; raise its version, so that others can tell`]
    })
  }

  async write({ users: _, ...lock }: FilmState): Promise<void> {
    await writeWhole(this.path, `${JSON.stringify(ordered(lock), null, 2)}\n`)
  }
}

/** Everything in which a film is no longer the one that was locked, in plain words. */
export function differences(locked: FilmLock, now: FilmState): string[] {
  const files = changedNames(locked.files, now.files)
  return [
    ...changedNames(locked.shots, now.shots, () => false).map(
      (shot) => `${shot}: ${lookUp(now.shots, shot) ? 'is new' : 'is gone'}`,
    ),
    ...Object.entries(now.shots).flatMap(([shot, its]) => {
      const was = lookUp(locked.shots, shot)
      return was ? shotDifferences(shot, was, its) : []
    }),
    ...(locked.finish.style === now.finish.style ? [] : ['the type, colours, volume, format or length changed']),
    ...files.map((file) => `${file} ${fateOf(file, locked, now)}${usedBy(file, now)}`),
    ...changedNames(locked.tools, now.tools).map(
      (tool) => `${tool} is ${lookUp(now.tools, tool) ?? 'gone'}, and was ${lookUp(locked.tools, tool) ?? 'not there'}`,
    ),
    // The same files may be shared out differently.
    ...(files.length === 0 && locked.finish.files !== now.finish.files ? ['what puts it together changed'] : []),
  ]
}

type ShotLock = FilmLock['shots'][string]

function shotDifferences(shot: string, was: ShotLock, now: ShotLock): string[] {
  return [
    ...(was.words === now.words ? [] : [`${shot}: its words, voice, timing or arrangement changed`]),
    ...changedNames(was.layers, now.layers).flatMap((name) => {
      const [before, after] = [lookUp(was.layers, name), lookUp(now.layers, name)]
      if (!before || !after) return [`${shot}/${name}: ${after ? 'is new' : 'is gone'}`]
      const what = [
        ...(before.plan === after.plan ? [] : ['what it shows']),
        ...(before.look === after.look ? [] : ['its look']),
        ...(before.files === after.files ? [] : ['its files']),
      ]
      return [`${shot}/${name}: ${what.join(' and ')} changed`]
    }),
  ]
}

function fateOf(file: string, locked: FilmLock, now: FilmLock): string {
  if (lookUp(now.files, file) === undefined) return 'is no longer used'
  return lookUp(locked.files, file) === undefined ? 'is used now, and was not' : 'was edited'
}

function usedBy(file: string, { users }: FilmState): string {
  const names = Object.entries(users).flatMap(([name, files]) => (files.includes(file) ? [name] : []))
  return names.length === 0 ? '' : ` (${names.join(', ')})`
}

/** Names that only one of them has, and those that differ. */
function changedNames<Value>(
  one: Readonly<Record<string, Value>>,
  other: Readonly<Record<string, Value>>,
  differ = (a: Value | undefined, b: Value | undefined) => textOf(a) !== textOf(b),
): string[] {
  const names = [...new Set([...Object.keys(one), ...Object.keys(other)])].sort()
  return names.filter((name) => {
    const [a, b] = [lookUp(one, name), lookUp(other, name)]
    return a === undefined || b === undefined || differ(a, b)
  })
}

/** Of plain data, whatever order its names are in. */
export function hashOfData(data: unknown): string {
  return createHash('sha256').update(textOf(data)).digest('hex')
}

export function hashOfBytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

function textOf(data: unknown): string {
  return JSON.stringify(ordered(data)) ?? 'nothing'
}

function ordered(data: unknown): unknown {
  if (Array.isArray(data)) return data.map(ordered)
  if (typeof data !== 'object' || data === null) return data
  const entries = Object.entries(data).sort(([one], [other]) => (one < other ? -1 : 1))
  return Object.fromEntries(entries.map(([name, value]) => [name, ordered(value)]))
}
