import { expect, test } from 'vitest'
import { wander } from '../src'

const FRAMES = Array.from({ length: 5000 }, (_, frame) => frame)

test('wandering is slow, stays in bounds, goes both ways, and never repeats itself exactly', () => {
  const values = FRAMES.map((frame) => wander(frame, 50, 3))
  expect(Math.max(...values)).toBeGreaterThan(0.6)
  expect(Math.min(...values)).toBeLessThan(-0.6)
  expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(1.65)
  const steps = values.slice(1).map((value, index) => Math.abs(value - (values[index] ?? 0)))
  expect(Math.max(...steps)).toBeLessThan(0.1)
  expect(values.slice(0, 1000)).not.toEqual(values.slice(1000, 2000))
})

test('the same frame and seed give the same value, before the shot begins too, and another seed another', () => {
  expect(wander(-20, 50, 3)).toBe(wander(-20, 50, 3))
  expect(FRAMES.map((frame) => wander(frame, 50, 3))).not.toEqual(FRAMES.map((frame) => wander(frame, 50, 4)))
})
