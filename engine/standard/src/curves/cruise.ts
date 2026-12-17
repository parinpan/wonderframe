/** Share of the time spent picking up speed, and again slowing. */
const RAMP = 0.25
const TOP_SPEED = 1 / (1 - RAMP)

/** Holds a steady speed between a soft start and a soft stop. */
export default function cruise(share: number): number {
  const t = Math.max(0, Math.min(1, share))
  if (t < RAMP) return (TOP_SPEED * t * t) / (2 * RAMP)
  if (t > 1 - RAMP) return 1 - (TOP_SPEED * (1 - t) ** 2) / (2 * RAMP)
  return TOP_SPEED * (t - RAMP / 2)
}
