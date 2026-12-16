export type SatelliteSpin =
  /** Keeps facing the same way in space: the common misconception. */
  | 'none'
  /** One turn per orbit: tidal locking. */
  | 'synchronous'
  /** Starts fast and settles into one turn per orbit. */
  | 'braking'

type Vector3 = readonly [number, number, number]

const FULL_TURN = Math.PI * 2
const BRAKING_EXTRA_TURNS = 2

/**
 * A circular orbit seen with north up (+Y), running anticlockwise from above,
 * as the Moon's does. Assets put 0° longitude on +X, so a yaw of `angle + π`
 * points the middle of the satellite's near side at the primary.
 */
export class SatelliteOrbit {
  private readonly startAngle: number

  constructor(
    private readonly options: {
      readonly distance: number
      readonly startDegrees: number
      readonly revolutions: number
      readonly spin: SatelliteSpin
    },
  ) {
    this.startAngle = (options.startDegrees / 360) * FULL_TURN
  }

  /** `progress` runs from 0 to 1 over the whole motion. */
  position(progress: number): Vector3 {
    const angle = this.angle(progress)
    return [Math.cos(angle) * this.options.distance, 0, -Math.sin(angle) * this.options.distance]
  }

  yaw(progress: number): number {
    return this.angle(progress) + Math.PI + this.facingOffset(progress)
  }

  /** How far the near side has turned away from the primary, in radians. */
  facingOffset(progress: number): number {
    switch (this.options.spin) {
      case 'synchronous':
        return 0
      case 'none':
        return this.startAngle - this.angle(progress)
      case 'braking':
        return -BRAKING_EXTRA_TURNS * FULL_TURN * (1 - progress) ** 2.4
      default:
        return this.options.spin satisfies never
    }
  }

  private angle(progress: number): number {
    return this.startAngle + progress * this.options.revolutions * FULL_TURN
  }
}
