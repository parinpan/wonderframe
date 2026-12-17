import { describe, expect, it } from 'vitest'
import { Performance } from '../toolkit/stage/choreography/performance'
import { SatelliteOrbit, type SatelliteSpin } from '../toolkit/stage/choreography/satellite-orbit'
import { Shot } from '../toolkit/stage/choreography/shot'

const FRAMES = Array.from({ length: 301 }, (_, frame) => frame / 300)

/** 1 when the middle of the near side points straight at the primary, -1 when directly away. */
function facing(spin: SatelliteSpin, progress: number): number {
  const orbit = new SatelliteOrbit({ distance: 10, startDegrees: 210, revolutions: 1, spin })
  const [x, , z] = orbit.position(progress)
  const yaw = orbit.yaw(progress)
  // Where +X (0° longitude) points after turning about +Y, against the way home.
  return (Math.cos(yaw) * -x + -Math.sin(yaw) * -z) / 10
}

describe('SatelliteOrbit', () => {
  it('keeps the near side on the primary at every frame when locked', () => {
    for (const progress of FRAMES) expect(facing('synchronous', progress)).toBeCloseTo(1, 10)
  })

  it('shows every side over one orbit when the satellite does not spin', () => {
    const seen = FRAMES.map((progress) => facing('none', progress))
    expect(Math.min(...seen)).toBeCloseTo(-1, 3)
    expect(seen[0]).toBeCloseTo(1, 10)
    const orbit = new SatelliteOrbit({ distance: 10, startDegrees: 210, revolutions: 1, spin: 'none' })
    for (const progress of FRAMES) expect(orbit.yaw(progress)).toBeCloseTo(orbit.yaw(0), 10)
  })

  it('slows down, never reverses, and ends locked when braking', () => {
    const orbit = new SatelliteOrbit({ distance: 10, startDegrees: 210, revolutions: 0.6, spin: 'braking' })
    const rates = FRAMES.slice(1).map((progress, index) => orbit.yaw(progress) - orbit.yaw(FRAMES[index] ?? 0))
    rates.slice(1).forEach((rate, index) => expect(rate).toBeLessThanOrEqual((rates[index] ?? 0) + 1e-9))
    expect(Math.min(...rates)).toBeGreaterThan(0)
    expect(facing('braking', 1)).toBeCloseTo(1, 10)
  })

  it('runs anticlockwise seen from above north', () => {
    const orbit = new SatelliteOrbit({ distance: 1, startDegrees: 0, revolutions: 1, spin: 'none' })
    const [x, , z] = orbit.position(0.25)
    expect([x, z].map((value) => Math.round(value))).toEqual([0, -1])
  })
})

describe('Performance', () => {
  const performance = new Performance(
    [{ clip: 'idle', at: 'start' }, { clip: 'look', at: 'reveal' }, { clip: 'point', at: 'show' }],
    { reveal: 30, show: 34 },
  )

  it('always blends to a total weight of one', () => {
    for (let frame = 0; frame < 120; frame++) {
      const total = performance.at(frame).reduce((sum, state) => sum + state.weight, 0)
      expect(total).toBeCloseTo(1, 10)
    }
  })

  it('settles on the latest clip', () => {
    expect(performance.at(90).find((state) => state.weight > 0.999)?.clip).toBe('point')
  })

  it('rejects a beat that waits for an unmarked cue', () => {
    expect(() => new Performance([{ clip: 'look', at: 'never' }], {})).toThrow(/unknown cue "never"/)
  })
})

describe('Shot', () => {
  it('projects its target to the centre of the frame', () => {
    const shot = new Shot({ position: [3, 5, 20], target: [1, 2, 0], fov: 24 })
    const { x, y } = shot.project([1, 2, 0])
    expect([x, y].map(Math.round)).toEqual([960, 540])
  })

  it('keeps the subject in frame all the way through a long pull-back', () => {
    const close = new Shot({ position: [4, 8, 62], target: [4, -1, 0], fov: 24 })
    const wide = new Shot({ position: [192, 64, 636], target: [192, -16, 0], fov: 24 })
    for (const progress of FRAMES) {
      const { x, y } = close.towards(wide, progress).project([0, 0, 0])
      expect(x).toBeGreaterThan(100)
      expect(x).toBeLessThan(1820)
      expect(y).toBeGreaterThan(100)
      expect(y).toBeLessThan(980)
    }
  })
})
