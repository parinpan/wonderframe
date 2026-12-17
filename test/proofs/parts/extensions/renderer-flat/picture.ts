import { crc32, deflateSync } from 'node:zlib'
import { cross, dot, minus, plus, times, unit, type Vector } from './algebra'
import type { Eye } from './camera'
import type { Triangle } from './model'
import type { Seen } from './scene'

/* Two ways to look at triangles: all the pixels at once, or along one line. */

/** Red, green and blue, from 0 to 1. */
export type Colour = Vector

const TOWARDS_LIGHT = unit([0.4, -0.6, 0.8])
const IN_SHADOW = 0.45
const NEAREST = 0.01
const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex')
const EIGHT_BIT_COLOUR = [8, 2, 0, 0, 0]

interface Size {
  readonly width: number
  readonly height: number
}

/** A whole PNG. The nearest triangle wins each pixel, and the lit side of everything is brighter. */
export function drawn(
  seen: readonly Seen[],
  eye: Eye,
  size: Size,
  colourOf: (role: string) => Colour,
  background: Colour,
): Buffer {
  const pixels = Buffer.alloc(size.width * size.height * 3)
  const depths = new Float64Array(size.width * size.height).fill(Number.POSITIVE_INFINITY)
  const paint = (index: number, colour: Colour) => {
    for (const [channel, value] of colour.entries()) pixels[index * 3 + channel] = Math.round(value * 255)
  }
  for (const index of depths.keys()) paint(index, background)
  for (const { role, triangles } of seen) {
    for (const triangle of triangles) {
      const colour = times(colourOf(role), litBy(triangle))
      eachPixel(triangle, eye, size, (index, depth) => {
        if (depth >= (depths[index] ?? 0)) return
        depths[index] = depth
        paint(index, colour)
      })
    }
  }
  return png(pixels, size)
}

/** How far along a line it meets a triangle, if it does. */
export function meets([a, b, c]: Triangle, from: Vector, way: Vector): number | undefined {
  const [side, other] = [minus(b, a), minus(c, a)]
  const across = cross(way, other)
  const size = dot(side, across)
  if (Math.abs(size) < 1e-12) return undefined
  const start = minus(from, a)
  const u = dot(start, across) / size
  const turned = cross(start, side)
  const v = dot(way, turned) / size
  const far = dot(other, turned) / size
  return u >= 0 && v >= 0 && u + v <= 1 && far > 0 ? far : undefined
}

function litBy([a, b, c]: Triangle): number {
  return IN_SHADOW + (1 - IN_SHADOW) * Math.max(0, dot(unit(cross(minus(b, a), minus(c, a))), TOWARDS_LIGHT))
}

function eachPixel(triangle: Triangle, eye: Eye, size: Size, visit: (index: number, depth: number) => void): void {
  const [a, b, c] = triangle.map((corner) => eye.project(corner)) as [Vector, Vector, Vector]
  if (Math.min(a[2], b[2], c[2]) < NEAREST) return
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  if (area === 0) return
  const span = (axis: 0 | 1, limit: number) =>
    [
      Math.max(0, Math.ceil(Math.min(a[axis], b[axis], c[axis]) - 0.5)),
      Math.min(limit - 1, Math.floor(Math.max(a[axis], b[axis], c[axis]) - 0.5)),
    ] as const
  const [left, right] = span(0, size.width)
  const [top, bottom] = span(1, size.height)
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const [px, py] = [x + 0.5, y + 0.5]
      const ofB = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area
      const ofC = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area
      const ofA = 1 - ofB - ofC
      if (ofA >= 0 && ofB >= 0 && ofC >= 0) visit(y * size.width + x, 1 / (ofA / a[2] + ofB / b[2] + ofC / c[2]))
    }
  }
}

function png(pixels: Buffer, { width, height }: Size): Buffer {
  const rows = Array.from({ length: height }, (_, row) =>
    Buffer.concat([Buffer.of(0), pixels.subarray(row * width * 3, (row + 1) * width * 3)]),
  )
  const header = Buffer.alloc(8)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', Buffer.concat([header, Buffer.from(EIGHT_BIT_COLOUR)])),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function chunk(kind: string, data: Buffer): Buffer {
  const named = Buffer.concat([Buffer.from(kind, 'latin1'), data])
  const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)]
  length.writeUInt32BE(data.length)
  check.writeUInt32BE(crc32(named))
  return Buffer.concat([length, named, check])
}

export const along = (from: Vector, way: Vector, far: number): Vector => plus(from, times(way, far))
