import type { Curve } from '@wonderframe/core'

const SWING = Math.PI * 1.5
const BOUNCE = 0.35
const CALM = 3.2

/** Overshoots, then settles. Its time is roughly when it first arrives, so it is still moving a little afterwards. */
export function snapWith(bounce: number): Curve {
  return (share) => {
    if (share <= 0) return 0
    const swing = SWING * share
    return 1 - Math.exp(-CALM * share) * (Math.cos(swing) + bounce * Math.sin(swing))
  }
}

export default snapWith(BOUNCE)
