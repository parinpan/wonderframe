import { DatabaseSync } from 'node:sqlite'
import { setTimeout as pause } from 'node:timers/promises'

const SQLITE_BUSY = 5
const MS_BETWEEN_TRIES = 100

/** Kept here too, because a lock that is garbage-collected is a lock that is gone. */
const held = new Set<ProcessLock>()

/**
 * Held by one process at a time. The operating system lets go when that process ends, however it ends,
 * so nothing is ever left locked by a crash. SQLite is only here for its locking; nothing is stored.
 *
 * Some network drives do not lock. There two commands may make the same thing twice, but never a wrong one.
 */
export class ProcessLock {
  private constructor(private readonly database: DatabaseSync) {}

  /** Nothing, if somebody else has it. */
  static try(file: string): ProcessLock | undefined {
    const database = new DatabaseSync(file, { timeout: 0 })
    try {
      database.exec('BEGIN EXCLUSIVE')
    } catch (error) {
      database.close()
      if (error instanceof Error && 'errcode' in error && error.errcode === SQLITE_BUSY) return undefined
      throw error
    }
    const lock = new ProcessLock(database)
    held.add(lock)
    return lock
  }

  static async take(file: string, onWait: () => void): Promise<ProcessLock> {
    let lock = ProcessLock.try(file)
    if (!lock) onWait()
    while (!lock) {
      await pause(MS_BETWEEN_TRIES)
      lock = ProcessLock.try(file)
    }
    return lock
  }

  release(): void {
    if (held.delete(this)) this.database.close()
  }
}
