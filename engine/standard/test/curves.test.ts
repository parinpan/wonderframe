import { describe, expect, test } from 'vitest'
import { cruise, settle, snap } from '../src'

const CURVES = { cruise, settle, snap }

const names = Object.keys(CURVES) as (keyof typeof CURVES)[]

describe('curves', () => {
  test.each(names)('%s rests before it starts, and ends where it should', (name) => {
    expect(CURVES[name](-0.5)).toBe(0)
    expect(CURVES[name](0)).toBe(0)
    expect(CURVES[name](4)).toBeCloseTo(1, 3)
  })

  test('cruise holds one speed through its middle', () => {
    const speeds = [0.3, 0.5, 0.7].map((share) => CURVES.cruise(share + 0.01) - CURVES.cruise(share))
    for (const speed of speeds) expect(speed).toBeCloseTo(0.01 / 0.75)
  })

  test('only snap goes past its end', () => {
    const highest = (name: keyof typeof CURVES) =>
      Math.max(...Array.from({ length: 200 }, (_, step) => CURVES[name](step / 100)))
    expect(highest('snap')).toBeGreaterThan(1.05)
    expect(highest('settle')).toBe(1)
    expect(highest('cruise')).toBe(1)
  })
})
