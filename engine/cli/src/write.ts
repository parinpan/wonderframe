import { randomUUID } from 'node:crypto'
import { closeSync, fsyncSync, linkSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { WfError } from '@wf/core'

/**
 * The only module that writes files. It refuses anything that begins like a picture, a film or a sound, so nothing
 * here can render by accident: media comes from the pod. (Narration, from M3, is the one exception it will grow.)
 * Each entry is an offset and the bytes that open a kind of media file.
 */
const SIGNATURES: readonly (readonly [number, readonly number[]])[] = [
  [0, [0x89, 0x50, 0x4e, 0x47]],
  [0, [0xff, 0xd8, 0xff]],
  [4, [0x66, 0x74, 0x79, 0x70]],
  [0, [0x1a, 0x45, 0xdf, 0xa3]],
  [0, [0x52, 0x49, 0x46, 0x46]],
  [0, [0x49, 0x44, 0x33]],
  [0, [0x76, 0x2f, 0x31, 0x01]],
]

export function refuseMedia(file: string, data: Uint8Array): void {
  if (SIGNATURES.some(([at, magic]) => magic.every((byte, index) => data[at + index] === byte))) {
    throw new WfError('WF-E-MEDIA-WRITE', `${file} begins like media data, which is not written here`)
  }
}

export function makeDir(dir: string, mode = 0o755): void {
  mkdirSync(dir, { recursive: true, mode })
}

/** A partial file, flushed, then put in place by `place`, and the folder flushed. */
function publish(file: string, text: string | Uint8Array, mode: number, place: (draft: string) => void): void {
  const data = Buffer.from(text)
  refuseMedia(file, data)
  const draft = `${file}.${randomUUID()}.wf-partial`
  const handle = openSync(draft, 'wx', mode)
  try {
    try {
      writeFileSync(handle, data)
      fsyncSync(handle)
    } finally {
      closeSync(handle)
    }
    place(draft)
  } finally {
    // It may hold a secret. After a rename it is gone already.
    rmSync(draft, { force: true })
  }
  const folder = openSync(dirname(file), 'r')
  try {
    fsyncSync(folder)
  } finally {
    closeSync(folder)
  }
}

/** Writes a file all at once, replacing what was there. */
export function writeWhole(file: string, text: string | Uint8Array, mode = 0o644): void {
  publish(file, text, mode, (draft) => renameSync(draft, file))
}

/** Puts a filled folder in the place of an empty one. Says no if that one holds something. */
export function placeDir(draft: string, target: string): boolean {
  try {
    renameSync(draft, target)
    return true
  } catch (error) {
    if (!['ENOTEMPTY', 'EEXIST'].includes((error as { code?: string }).code ?? '')) throw error
    return false
  }
}

/** Removes a draft folder, if it is still there. It may hold a key. */
export function removeDraft(draft: string): void {
  rmSync(draft, { recursive: true, force: true })
}

/** For a file that must not replace anything, even one that appears while this runs: a link fails if it exists. */
export function writeNew(file: string, text: string | Uint8Array, mode = 0o644): void {
  publish(file, text, mode, (draft) => {
    try {
      linkSync(draft, file)
    } catch (error) {
      if ((error as { code?: string }).code !== 'EEXIST') throw error
      throw new WfError('WF-E-EXISTS', `${file} is already there`)
    }
  })
}
