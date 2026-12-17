/** A picture's own width and height, in whatever unit it has. Only the beginning of the file is read. */
export interface PictureSize {
  readonly width: number
  readonly height: number
}

const PNG = [0x89, 0x50, 0x4e, 0x47]
const JPEG = [0xff, 0xd8]
/** In a JPEG, the pieces whose names are in this range hold its size, except for three that hold something else. */
const FIRST_FRAME = 0xc0
const LAST_FRAME = 0xcf
const NOT_FRAMES = [0xc4, 0xc8, 0xcc]
/** Where a camera notes how it was held, as a small file of its own inside the picture. */
const NOTES = 0xe1
const NOTES_NAME = 'Exif'
const HELD = 0x0112
const ENTRY_BYTES = 12
/** From this value on, the camera was held sideways, and every viewer turns the picture upright. */
const FIRST_SIDEWAYS = 5

/** Undefined when it is not a PNG, a JPEG or an SVG that says how large it is, or when part of it is missing. */
export function pictureSize(bytes: Uint8Array): PictureSize | undefined {
  try {
    return sizeIn(bytes)
  } catch (error) {
    // Reading past the end of a file that was cut short.
    if (error instanceof RangeError) return undefined
    throw error
  }
}

function sizeIn(bytes: Uint8Array): PictureSize | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (startsWith(bytes, PNG)) return { width: view.getUint32(16), height: view.getUint32(20) }
  if (startsWith(bytes, JPEG)) return jpegSize(view)
  return svgSize(new TextDecoder().decode(bytes))
}

function jpegSize(view: DataView): PictureSize | undefined {
  let at = JPEG.length
  let isSideways = false
  while (at + 9 < view.byteLength) {
    const piece = view.getUint8(at + 1)
    if (piece === NOTES) isSideways ||= wasHeldSideways(view, at + 4)
    if (piece >= FIRST_FRAME && piece <= LAST_FRAME && !NOT_FRAMES.includes(piece)) {
      const [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)]
      return isSideways ? { width: height, height: width } : { width, height }
    }
    at += 2 + view.getUint16(at + 2)
  }
  return undefined
}

function wasHeldSideways(view: DataView, notes: number): boolean {
  const name = Array.from(NOTES_NAME, (_, index) => String.fromCharCode(view.getUint8(notes + index))).join('')
  if (name !== NOTES_NAME) return false
  const start = notes + NOTES_NAME.length + 2
  const isLittleEnd = view.getUint8(start) === 'I'.charCodeAt(0)
  const list = start + view.getUint32(start + 4, isLittleEnd)
  const entries = Array.from(
    { length: view.getUint16(list, isLittleEnd) },
    (_, index) => list + 2 + index * ENTRY_BYTES,
  )
  const held = entries.find((entry) => view.getUint16(entry, isLittleEnd) === HELD)
  return held !== undefined && view.getUint16(held + 8, isLittleEnd) >= FIRST_SIDEWAYS
}

function svgSize(text: string): PictureSize | undefined {
  const root = /<svg\b[^>]*>/.exec(text.replace(/<!--(.|\n)*?-->/g, ''))?.[0] ?? ''
  const [, , width, height] = (/\bviewBox\s*=\s*["']([^"']+)["']/.exec(root)?.[1] ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  return width && height ? { width, height } : undefined
}

function startsWith(bytes: Uint8Array, start: readonly number[]): boolean {
  return start.every((byte, index) => bytes[index] === byte)
}
