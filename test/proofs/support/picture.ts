import { readFile, writeFile } from 'node:fs/promises'
import { crc32, deflateSync, inflateSync } from 'node:zlib'

/** Pixels, row by row. Three channels are opaque; a fourth is straight alpha. */
export interface Picture {
  readonly width: number
  readonly height: number
  readonly channels: 3 | 4
  readonly pixels: Uint8Array
}

const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex')
const CHANNELS: Readonly<Record<number, 3 | 4>> = { 2: 3, 6: 4 }
const BRIGHTEST = 255

/** Reads the one kind of PNG our renderers write: eight bits a channel, not interlaced. */
export async function readPicture(file: string): Promise<Picture> {
  const bytes = await readFile(file)
  if (!bytes.subarray(0, SIGNATURE.length).equals(SIGNATURE)) throw new Error(`${file} is not a PNG`)
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  const channels = CHANNELS[bytes[25] ?? -1]
  if (bytes[24] !== 8 || !channels || bytes[28] !== 0) throw new Error(`${file} is a kind of PNG this cannot read`)

  const data: Buffer[] = []
  for (let at = SIGNATURE.length; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at)
    if (bytes.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(bytes.subarray(at + 8, at + 8 + length))
    at += length + 12
  }
  return { width, height, channels, pixels: unfilter(inflateSync(Buffer.concat(data)), width * channels, channels) }
}

export function writePicture(file: string, picture: Picture): Promise<void> {
  return writeFile(file, encode(picture))
}

/** Peak signal-to-noise ratio in decibels. Identical pictures are infinitely alike. */
export function likeness(a: Picture, b: Picture): number {
  if (a.width !== b.width || a.height !== b.height || a.channels !== b.channels) return 0
  const squares = a.pixels.reduce((sum, value, index) => sum + (value - (b.pixels[index] ?? 0)) ** 2, 0)
  return 10 * Math.log10(BRIGHTEST ** 2 / (squares / a.pixels.length))
}

function encode({ width, height, channels, pixels }: Picture): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, channels === 4 ? 6 : 2], 8)
  const stride = width * channels
  const rows = Buffer.alloc(height * (stride + 1))
  for (let row = 0; row < height; row += 1) {
    rows.set(pixels.subarray(row * stride, (row + 1) * stride), row * (stride + 1) + 1)
  }
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND')])
}

function chunk(type: string, data: Buffer = Buffer.alloc(0)): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const ends = Buffer.alloc(8)
  ends.writeUInt32BE(data.length, 0)
  ends.writeUInt32BE(crc32(body), 4)
  return Buffer.concat([ends.subarray(0, 4), body, ends.subarray(4)])
}

/** Undoes the PNG row filters: each byte was stored as its difference from its neighbours. */
function unfilter(rows: Buffer, stride: number, channels: number): Uint8Array {
  const height = rows.length / (stride + 1)
  // A blank row above and a blank pixel to the left, so that every byte has neighbours.
  const padded = channels + stride
  const bytes = new Uint8Array((height + 1) * padded)
  const pixels = new Uint8Array(height * stride)
  for (let row = 0; row < height; row += 1) {
    const from = row * (stride + 1)
    const filter = rows[from] ?? 0
    const to = (row + 1) * padded + channels
    for (let column = 0; column < stride; column += 1) {
      const at = to + column
      const [left = 0, up = 0, corner = 0] = [at - channels, at - padded, at - padded - channels].map((i) => bytes[i])
      bytes[at] = (rows[from + 1 + column] ?? 0) + predict(filter, left, up, corner)
    }
    pixels.set(bytes.subarray(to, to + stride), row * stride)
  }
  return pixels
}

function predict(filter: number, left: number, up: number, corner: number): number {
  if (filter === 1) return left
  if (filter === 2) return up
  if (filter === 3) return (left + up) >> 1
  if (filter !== 4) return 0
  const guess = left + up - corner
  const distances = [left, up, corner].map((value) => Math.abs(guess - value))
  return [left, up, corner][distances.indexOf(Math.min(...distances))] ?? 0
}
