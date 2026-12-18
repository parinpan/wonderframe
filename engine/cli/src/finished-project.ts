import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { type Finished, FinishedSchema } from '@wonderframe/core'
import { readData } from './data-file'
import { exists } from './exists'
import type { ProjectFolder } from './project-folder'
import { hashOf, ProtectedFiles } from './protected-files'

/**
 * A project that is done: its record says what it was and what made it, and its protected files are exactly as they
 * were. Nothing is made from it, so this reads and never writes.
 */
export class FinishedProject {
  private readonly files: ProtectedFiles

  constructor(
    private readonly root: string,
    private readonly folder: ProjectFolder,
  ) {
    this.files = new ProtectedFiles(root, folder.path)
  }

  /** What `project.json` says of it. */
  async record(): Promise<Finished> {
    const record = await readData(join(this.folder.path, 'project.json'), FinishedSchema)
    if (record.id !== this.folder.id) throw new Error(`${this.folder.path} calls itself "${record.id}"`)
    return record
  }

  /** Whatever is wrong with its record or its files, in plain words. */
  async problems(): Promise<string[]> {
    const files = await this.files.problems()
    const record = await this.recordProblems().catch((error: unknown) => [
      error instanceof Error ? error.message : `${error}`,
    ])
    return [...record, ...files]
  }

  /**
   * Whatever is wrong with its record, without reading its protected files, so that a checkout without them can tell.
   * Each film must be one of those files. What it points to in the project must be there, inside it, and unchanged.
   */
  async recordProblems(): Promise<string[]> {
    const { films, kept, sha256 } = await this.record()
    const protectedNames = new Set(await this.files.names())
    const pointed = [
      ...films.map(({ id, declared }) => ({ what: `${id}: ${declared}`, file: declared })),
      ...Object.entries(kept).map(([what, file]) => ({ what: `its ${what}, ${file},`, file })),
    ]
    const wanted = new Set(pointed.map(({ file }) => file))
    const found = await Promise.all([
      ...films.map(({ id, file }) =>
        protectedNames.has(file) ? undefined : `${id}: ${file} is not among the files that may never change`,
      ),
      ...pointed.map(async ({ what, file }) => {
        const wrong = await this.wrongWith(file, sha256[file])
        return wrong && `${what} ${wrong}`
      }),
      ...Object.keys(sha256).map((file) =>
        wanted.has(file) ? undefined : `${file} has a checksum, and nothing points to it`,
      ),
    ])
    return found.filter((problem) => problem !== undefined)
  }

  /** What it points to is its own, so that it cannot lean on a file that may go with something else, and as it was. */
  private async wrongWith(file: string, expected: string | undefined): Promise<string | undefined> {
    const path = resolve(this.folder.path, file)
    const fromHere = relative(this.folder.path, path)
    if (isAbsolute(file) || fromHere === '..' || fromHere.startsWith(`..${sep}`)) return 'is not in the project'
    const hash = await hashOf(path)
    if (hash === undefined) return 'is missing'
    if (expected === undefined) return 'has no checksum in the record'
    return hash === expected ? undefined : 'has changed'
  }

  /** What it was and what made it, for whoever reads it after that is gone. */
  async explain(): Promise<string> {
    const { id, summary, keywords, madeWith, films, kept, note } = await this.record()
    const archived = (await exists(join(this.root, madeWith.archive))) ? 'here' : 'not on this computer'
    const count = (await this.files.names()).length
    return [
      `${id}: ${summary}`,
      `Finished: nothing is made from it again. wf verify ${this.folder.called} checks its ${count} protected files.`,
      '',
      `Made with ${madeWith.engine}.`,
      `  Git tag ${madeWith.tag}`,
      `  archive ${madeWith.archive} (${archived})`,
      '',
      'Films:',
      ...films.map(
        ({ id: film, title, file, declared }) => `  ${film}: ${title}\n    ${file}, declared in ${declared}`,
      ),
      '',
      'Kept:',
      ...Object.entries(kept).map(([what, file]) => `  ${what}: ${file}`),
      '',
      `Its own names: ${keywords.join(', ') || 'none'}`,
      ...(note ? ['', note] : []),
    ].join('\n')
  }
}
