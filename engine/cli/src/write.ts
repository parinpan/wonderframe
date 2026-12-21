import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, renameSync, writeSync } from 'node:fs'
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

/** Writes a file all at once: a partial file, flushed, renamed over the target, and the folder flushed. */
export function writeWhole(file: string, text: string | Uint8Array, mode = 0o644): void {
  const data = Buffer.from(text)
  refuseMedia(file, data)
  const draft = `${file}.${randomUUID()}.wf-partial`
  const handle = openSync(draft, 'wx', mode)
  try {
    writeSync(handle, data)
    fsyncSync(handle)
  } finally {
    closeSync(handle)
  }
  renameSync(draft, file)
  const folder = openSync(dirname(file), 'r')
  try {
    fsyncSync(folder)
  } finally {
    closeSync(folder)
  }
}

/** For a file that must not replace anything. */
export function writeNew(file: string, text: string | Uint8Array, mode = 0o644): void {
  if (existsSync(file)) throw new WfError('WF-E-EXISTS', `${file} is already there`)
  writeWhole(file, text, mode)
}
