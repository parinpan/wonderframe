/** How far a movement has got, given the share of its time that has passed. Before 0 it is 0. */
export type Curve = (share: number) => number

/** Share of a cruise spent picking up speed, and again slowing. */
const CRUISE_RAMP = 0.25
const SNAP_SWING = Math.PI * 1.5
const SNAP_BOUNCE = 0.35
const SNAP_CALM = 3.2

/** Leaves and arrives gently. */
export function settle(share: number): number {
  const t = between0And1(share)
  return t * t * t * (t * (6 * t - 15) + 10)
}

/** Holds a steady speed between a soft start and a soft stop. */
function cruise(share: number): number {
  const t = between0And1(share)
  const topSpeed = 1 / (1 - CRUISE_RAMP)
  if (t < CRUISE_RAMP) return (topSpeed * t * t) / (2 * CRUISE_RAMP)
  if (t > 1 - CRUISE_RAMP) return 1 - (topSpeed * (1 - t) ** 2) / (2 * CRUISE_RAMP)
  return topSpeed * (t - CRUISE_RAMP / 2)
}

/** Overshoots, then settles. Its time is roughly when it first arrives, so it is still moving a little afterwards. */
function snap(share: number): number {
  if (share <= 0) return 0
  const swing = SNAP_SWING * share
  return 1 - Math.exp(-SNAP_CALM * share) * (Math.cos(swing) + SNAP_BOUNCE * Math.sin(swing))
}

export const CURVES = { settle, cruise, snap } satisfies Record<string, Curve>

function between0And1(value: number): number {
  return Math.max(0, Math.min(1, value))
}
