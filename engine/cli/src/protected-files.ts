import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { z } from 'zod'
import { concurrently } from './concurrently'
import { exists } from './exists'
import type { Workspace } from './workspace'

/** What a finished project declares in `protected.json`. The list is in the form `shasum` writes. */
const DeclarationSchema = z.strictObject({
  list: z.string(),
  /** Of the list itself, so that shortening it is noticed too. */
  sha256: z.string(),
})

const DECLARATION = 'protected.json'
const LISTED = /^([0-9a-f]{64}) [ *](.+)$/
const FILES_AT_ONCE = 8

/** Finished work that may never change. A missing file is as wrong as an edited one. */
export class ProtectedFiles {
  constructor(
    private readonly root: string,
    private readonly projectPath: string,
  ) {}

  /** What no longer matches, in plain words. */
  async problems(): Promise<string[]> {
    const { list, sha256 } = DeclarationSchema.parse(
      JSON.parse(await readFile(join(this.projectPath, DECLARATION), 'utf8')),
    )
    const listFile = join(this.projectPath, list)
    if ((await hashOf(listFile)) !== sha256) return [`${list} is missing or has been edited`]

    const entries = (await readFile(listFile, 'utf8')).trimEnd().split('\n')
    const found = await concurrently(entries, FILES_AT_ONCE, async (entry) => {
      const [, expected, name = entry] = LISTED.exec(entry) ?? []
      const actual = await hashOf(join(this.root, name))
      if (actual === undefined) return `${name} is missing`
      return actual === expected ? [] : `${name} has changed`
    })
    return found.flat()
  }
}

export function isFinished(projectPath: string): Promise<boolean> {
  return exists(join(projectPath, DECLARATION))
}

/** Films that declare finished work, those that profiles keep for themselves among them. */
export async function finishedProjects(where: Workspace): Promise<string[]> {
  const shelves = (await foldersIn(where.profiles)).map((profile) => ({
    folder: join(where.profiles, profile, 'films'),
    prefix: `${profile}/`,
  }))
  const found = await Promise.all(
    [{ folder: where.projects, prefix: '' }, ...shelves].map(async ({ folder, prefix }) => {
      const films = await foldersIn(folder)
      const finished = await Promise.all(films.map((name) => isFinished(join(folder, name))))
      return films.filter((_, index) => finished[index]).map((name) => `${prefix}${name}`)
    }),
  )
  return found.flat()
}

async function foldersIn(folder: string): Promise<string[]> {
  if (!(await exists(folder))) return []
  const entries = await readdir(folder, { withFileTypes: true })
  return entries.filter((entry) => entry.isDirectory()).map(({ name }) => name)
}

async function hashOf(file: string): Promise<string | undefined> {
  if (!(await exists(file))) return undefined
  const hash = createHash('sha256')
  await pipeline(createReadStream(file), hash)
  return hash.digest('hex')
}
