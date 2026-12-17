import { expect, test } from 'vitest'
import { at, attend, run, shot } from '../src'

const base = {
  set: 'set.workshop',
  cast: { lock: 'instrument.padlock' },
  say: 'x',
  camera: { on: 'lock.works', framing: 'wide' },
} as const

test('names the library does not publish fail to compile', () => {
  // Each line below is checked by `tsc`: an unused "expect-error" is itself an error.
  // @ts-expect-error no such anchor
  shot('a', { ...base, beats: [at('start', attend('lock.hinge'))] })
  // @ts-expect-error no such control
  shot('b', { ...base, beats: [at('start', run('lock.spin', { to: 'open' }))] })
  // @ts-expect-error no such resource
  shot('c', { ...base, cast: { lock: 'instrument.padlok' }, beats: [] })
  expect(shot('d', { ...base, beats: [at('start', run('lock.turn', { to: 'open' }))] }).cast.lock).toEqual({
    id: 'instrument.padlock',
  })
})
