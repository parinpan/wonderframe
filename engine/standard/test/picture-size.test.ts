import { expect, test } from 'vitest'
import { pictureSize } from '../src/picture/size'

const bytes = (...parts: (string | number)[]) =>
  new Uint8Array(parts.flatMap((part) => (typeof part === 'string' ? Array.from(Buffer.from(part, 'hex')) : [part])))

/** The two pieces of a JPEG that matter here: how the camera was held, and the size of what it saw, 40 by 30. */
const exif = (held: string) => `ffe10022457869660000${'4d4d002a00000008'}0001011200030000000100${held}000000000000`
const SIZE = 'ffc0001108001e0028030111000211010311010000000000'

test('a picture says how large it is, in each kind that a film may use', () => {
  expect(pictureSize(bytes('89504e470d0a1a0a0000000d49484452', '00000280', '000001e0'))).toEqual({
    width: 640,
    height: 480,
  })
  expect(pictureSize(bytes('ffd8', SIZE))).toEqual({ width: 40, height: 30 })
  const svg = (text: string) => pictureSize(new TextEncoder().encode(text))
  expect(svg('<?xml version="1.0"?>\n<svg viewBox="0 0 16 9"/>')).toEqual({ width: 16, height: 9 })
  expect(svg("<!-- <svg> --><svg viewBox = '0 0 16 9'/>")).toEqual({ width: 16, height: 9 })
  expect(svg('<svg width="10"/>')).toBeUndefined()
  expect(svg('a letter')).toBeUndefined()
})

test('a photo from a phone held sideways is as tall as it is shown', () => {
  expect(pictureSize(bytes('ffd8', exif('01'), SIZE))).toEqual({ width: 40, height: 30 })
  expect(pictureSize(bytes('ffd8', exif('06'), SIZE))).toEqual({ width: 30, height: 40 })
})

test('a file that was cut short says nothing, instead of failing in words nobody understands', () => {
  expect(pictureSize(bytes('89504e470d0a1a0a'))).toBeUndefined()
  expect(pictureSize(bytes('ffd8', exif('01').slice(0, 24)))).toBeUndefined()
})
