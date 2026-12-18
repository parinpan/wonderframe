import type { Score, ValueAt, Verb } from '@wonderframe/core'
import { settle, wander } from '@wonderframe/standard'
import { expect, test } from 'vitest'
import arc from '../verbs/arc'
import aside from '../verbs/aside'
import flicker from '../verbs/flicker'
import slide from '../verbs/slide'
import spin from '../verbs/spin'

const FPS = 30
const HEARD = 60
const SHOT = { durationInFrames: 300 }

/** What a verb layers on each control, told on the second second. */
function layersOf(verb: unknown, told: object): Record<string, (frame: number) => number> {
  const { data, play } = verb as Verb
  const layers = new Map<string, ValueAt>()
  const score = {
    fps: FPS,
    heard: HEARD,
    framesFor: (seconds: number) => Math.round(seconds * FPS),
    control: (target: string) => ({ layer: (at: ValueAt) => void layers.set(target, at) }),
  }
  play(data.parse(told), score as unknown as Score)
  return Object.fromEntries([...layers].map(([target, at]) => [target, (frame) => at(frame, SHOT)]))
}

/** How far something goes in one frame. */
const speedAt = (at: ((frame: number) => number) | undefined, frame: number) =>
  ((at?.(frame + 0.01) ?? 0) - (at?.(frame - 0.01) ?? 0)) / 0.02

test('an arc starts where the framing is, and is moving on the first frame and on the last', () => {
  const told = { stage: 'shed', degrees: 20, rise: -6, closer: 0.25, beyondSeconds: 2 }
  const { 'shed.orbit': orbit, 'shed.rise': rise, 'shed.distance': distance, ...others } = layersOf(arc, told)
  expect(others).toEqual({})
  // It set off 60 frames before a shot of 300, and arrives 60 after it.
  const gone = settle(360 / 420) - settle(60 / 420)
  expect([orbit?.(0), rise?.(0), distance?.(0)].map((value) => (value ?? Number.NaN) + 0)).toEqual([0, 0, 1])
  expect(orbit?.(300)).toBeCloseTo(20 * gone, 9)
  expect(rise?.(300)).toBeCloseTo(-6 * gone, 9)
  expect(distance?.(300)).toBeCloseTo(1 - 0.25 * gone, 9)
  for (const frame of [0, 300]) expect(speedAt(orbit, frame)).toBeGreaterThan(0.005)
})

test('a subject moves aside to the right and up, so its camera goes left and down', () => {
  const { 'shed.across': across, 'shed.up': up } = layersOf(aside, { stage: 'shed', across: 0.2, up: 0.1 })
  for (const frame of [-1, 0, 300]) expect([across?.(frame), up?.(frame)]).toEqual([-0.2, -0.1])
})

test('a light that flickers stays around its usual strength, as far as it was told and as quickly', () => {
  const told = { target: 'lantern.glow', by: 0.2, seconds: 0.5, seed: 7 }
  const { 'lantern.glow': glow } = layersOf(flicker, told)
  const frames = Array.from({ length: 3000 }, (_, frame) => glow?.(frame) ?? 0)
  expect(frames.slice(0, 50)).toEqual(Array.from({ length: 50 }, (_, frame) => 1 + 0.2 * wander(frame, 15, 7)))
  expect(Math.abs(frames.reduce((sum, each) => sum + each, 0) / frames.length - 1)).toBeLessThan(0.02)
  expect(Math.max(...frames)).toBeGreaterThan(1.08)
  expect(Math.min(...frames)).toBeLessThan(0.92)
})

test('something slides along steadily, in its own units, and is where it was told on the beat', () => {
  const { 'cloud.drift': drift } = layersOf(slide, { target: 'cloud.drift', from: 0.5, perSecond: -0.25 })
  expect([HEARD - FPS, HEARD, HEARD + 2 * FPS].map((frame) => drift?.(frame))).toEqual([0.75, 0.5, 0])
})

test('a wheel spins steadily, and is where it was told on the beat', () => {
  const { 'wheel.turn': turn } = layersOf(spin, { target: 'wheel.turn', from: 10, degreesPerSecond: 90 })
  expect([HEARD - FPS, HEARD, HEARD + 2 * FPS].map((frame) => turn?.(frame))).toEqual([-80, 10, 190])
})

test('a wheel that loses its speed coasts on, never turns back, and then stands still', () => {
  const told = { target: 'wheel.turn', from: 10, degreesPerSecond: 90, fadesSeconds: 2 }
  const { 'wheel.turn': turn } = layersOf(spin, told)
  const full = 90 / FPS
  expect(turn?.(HEARD - FPS)).toBe(-80)
  expect(turn?.(HEARD)).toBe(10)
  // Every speed on the way is what is left of it, as `settle` says.
  for (const since of [0.5, 15, 30, 45, 59.5]) {
    expect(speedAt(turn, HEARD + since)).toBeCloseTo(full * (1 - settle(since / 60)), 4)
  }
  expect(turn?.(HEARD + 60)).toBeCloseTo(10 + 90, 9)
  expect(turn?.(HEARD + 500)).toBe(turn?.(HEARD + 60))
})
