import { plateName } from '@wonderframe/core'
import { expect, test } from 'vitest'
import { bestPictures, type Gathered } from '../src/kept-pictures'

const drawn = (version: string, ...frames: number[]): Gathered => ({
  version,
  folder: `/${version}`,
  names: new Set(frames.map(plateName)),
})

function shownOf(...request: Parameters<typeof bestPictures>) {
  const { source, standing } = bestPictures(...request)
  const { shown } = source.data as { shown: (string | null)[] }
  return shown.map((name, frame) => `${standing[frame]} ${name && source.files[name]}`)
}

test('a frame shows its own picture, in the best quality there is', () => {
  expect(shownOf(2, [drawn('final', 1), drawn('draft', 0, 1)], [])).toEqual([
    'right /draft/0000.png',
    'right /final/0001.png',
  ])
})

test('without its own, it shows the nearest of the same shot before any from an older version', () => {
  expect(shownOf(4, [drawn('board', 0, 3)], [drawn('before', 0, 1, 2, 3)])).toEqual([
    'right /board/0000.png',
    'nearby /board/0000.png',
    'nearby /board/0003.png',
    'right /board/0003.png',
  ])
})

test('an older version is marked as old, even where the frame has the same number', () => {
  expect(shownOf(3, [drawn('draft')], [drawn('last', 0), drawn('earlier', 1)])).toEqual([
    'old /last/0000.png',
    'old /earlier/0001.png',
    'old /earlier/0001.png',
  ])
  expect(shownOf(1, [], [])).toEqual(['none null'])
})

test('no two versions of a picture share a name, so a browser cannot confuse them', () => {
  const nameIn = (version: string) => Object.keys(bestPictures(1, [drawn(version, 0)], []).source.files)[0]
  expect(nameIn('one')).not.toBe(nameIn('two'))
})
