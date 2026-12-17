import { randomUUID } from 'node:crypto'
import { rmSync } from 'node:fs'
import { mkdir, readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isMissing } from './files'
import { ProcessLock } from './process-lock'

const OWNER = 'owner.lock'
const DAY_MS = 86_400_000

const open = new Set<string>()
process.once('exit', () => {
  for (const path of open) rmSync(path, { recursive: true, force: true })
})

/** A folder only this command uses, so that two at once never meet. It goes when the command ends. */
export class WorkFolder {
  private count = 0

  private constructor(
    readonly path: string,
    /** Held for as long as the folder is in use. */
    readonly owner: ProcessLock,
  ) {}

  static async create(parent: string): Promise<WorkFolder> {
    await mkdir(parent, { recursive: true })
    await sweep(parent)
    const path = join(parent, randomUUID())
    await mkdir(path)
    const owner = ProcessLock.try(join(path, OWNER))
    if (!owner) throw new Error(`${path} was taken by somebody else`)
    open.add(path)
    return new WorkFolder(path, owner)
  }

  /** A new empty folder inside this one. */
  async folder(name: string): Promise<string> {
    this.count += 1
    const path = join(this.path, `${name}-${this.count}`)
    await mkdir(path)
    return path
  }
}

/**
 * Removes what killed commands left behind. A day's grace, because on a drive that cannot lock,
 * a folder in use looks abandoned.
 */
async function sweep(parent: string): Promise<void> {
  for (const name of await readdir(parent)) {
    const path = join(parent, name)
    try {
      if (Date.now() - (await stat(path)).mtimeMs < DAY_MS) continue
      const owner = ProcessLock.try(join(path, OWNER))
      if (!owner) continue
      owner.release()
      await rm(path, { recursive: true })
    } catch (error) {
      // Another command is sweeping too.
      if (!isMissing(error)) throw error
    }
  }
}
