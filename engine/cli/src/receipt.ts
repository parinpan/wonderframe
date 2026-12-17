import { readFile } from 'node:fs/promises'
import { release } from 'node:os'
import { hashOfBytes } from './film-lock'

/** What every final of one command shares. */
export interface Occasion {
  readonly film: string
  readonly commit: string
  /** The hash of its lock, which says the rest. */
  readonly lock: string
}

/**
 * What goes beside a finished file: which commit it came from, and which lock it met. Whoever has that commit has
 * everything it was made from. The file's own hash says whether the receipt is about this file.
 */
export async function receiptOf(made: string, name: string, { film, commit, lock }: Occasion): Promise<string> {
  const receipt = {
    film,
    file: name,
    sha256: hashOfBytes(await readFile(made)),
    commit,
    lock,
    node: process.versions.node,
    system: `${process.platform} ${process.arch} ${release()}`,
    madeAt: new Date().toISOString(),
  }
  return `${JSON.stringify(receipt, null, 2)}\n`
}

export function receiptBeside(file: string): string {
  return `${file}.receipt.json`
}
