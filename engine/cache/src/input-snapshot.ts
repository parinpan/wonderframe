import { access, chmod, constants, copyFile, mkdir } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { hashOf, isMissing } from './files'

const READ_ONLY = 0o444

export interface SnapshotFile {
  /** From the repository's root, so that a key does not depend on where the repository is. */
  readonly name: string
  readonly copy: string
  /** Of the copy, never of the original. */
  readonly sha256: string
}

/**
 * A private, read-only copy of the files a render reads, made as they are asked for. Keys are worked out
 * from the copies and renderers read only the copies, so a file edited meanwhile can do no harm.
 */
export class InputSnapshot {
  private readonly files = new Map<string, Promise<SnapshotFile | undefined>>()

  /** `root` is the repository, `path` an empty folder for the copies. */
  constructor(
    private readonly root: string,
    readonly path: string,
  ) {}

  /** Copies a file the first time, and returns the same copy ever after. Nothing, if there is no such file. */
  take(file: string): Promise<SnapshotFile | undefined> {
    const known = this.files.get(file)
    if (known) return known
    const taken = this.copy(file)
    this.files.set(file, taken)
    return taken
  }

  /** Where a file or folder of the repository is in here, whether or not it has been copied. */
  placeOf(path: string): string {
    return join(this.path, this.nameOf(path))
  }

  private async copy(file: string): Promise<SnapshotFile | undefined> {
    const copy = this.placeOf(file)
    try {
      // First, so that looking for a file that is not there leaves no empty folder behind.
      await access(file)
      await mkdir(dirname(copy), { recursive: true })
      // An instant copy where the system offers one, and an ordinary one elsewhere.
      await copyFile(file, copy, constants.COPYFILE_FICLONE)
    } catch (error) {
      if (isMissing(error)) return undefined
      throw error
    }
    await chmod(copy, READ_ONLY)
    return { name: this.nameOf(file), copy, sha256: await hashOf(copy) }
  }

  private nameOf(path: string): string {
    const name = relative(this.root, path)
    if (name.startsWith('..') || isAbsolute(name)) throw new Error(`${path} is outside ${this.root}`)
    return name
  }
}
