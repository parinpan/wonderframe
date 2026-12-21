import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, renameSync, writeSync } from 'node:fs'
import { dirname } from 'node:path'
import { WfError } from '@wf/core'

/**
 * The only module that writes files. It refuses anything that begins like a picture, a film or a sound, so nothing
 * here can render by accident: media comes from the pod. (Narration, from M3, is the one exception it will grow.)
 */
const SIGNATURES: readonly (readonly [string, number, string])[] = [
  ['PNG', 0, '\x89PNG'],
  ['JPEG', 0, '\xff\xd8\xff'],
  ['MP4 or MOV', 4, 'ftyp'],
  ['Matroska', 0, '\x1a\x45\xdf\xa3'],
  ['WAV or other RIFF', 0, 'RIFF'],
  ['ID3 audio', 0, 'ID3'],
  ['EXR', 0, '\x76\x2f\x31\x01'],
]

export function refuseMedia(file: string, data: Uint8Array): void {
  for (const [name, at, magic] of SIGNATURES) {
    if (Buffer.from(data.subarray(at, at + magic.length)).equals(Buffer.from(magic, 'latin1'))) {
      throw new WfError('WF-E-MEDIA-WRITE', `${file} begins like ${name} data, which is not written here`)
    }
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
