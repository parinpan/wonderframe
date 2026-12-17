/* Chosen by measuring 20,000 frames: it strays 0.45 from rest on average (RMS), and passes it about 1.35 times a period. */
const STRENGTH = 3.3
const PACE = 0.85

/**
 * A slow, organic drift around 0, seldom beyond 1 and never beyond 1.65, for breath, wind and flame. The same frame
 * and seed always give the same value. `period` is about how many frames pass between one whim and the next.
 */
export function wander(frame: number, period: number, seed: number): number {
  const at = (frame * PACE) / period
  const step = Math.floor(at)
  const past = at - step
  const before = leaning(step, seed) * past
  const after = leaning(step + 1, seed) * (past - 1)
  return STRENGTH * (before + (after - before) * fade(past))
}

function fade(t: number): number {
  return t * t * t * (t * (6 * t - 15) + 10)
}

/** A slope between -1 and 1 for each step, mixed from its number so that neighbours have nothing in common. */
function leaning(step: number, seed: number): number {
  let bits = Math.imul(step, 0x27d4eb2d) ^ Math.imul(Math.round(seed * 1000), 0x165667b1)
  bits = Math.imul(bits ^ (bits >>> 15), 0x85ebca6b)
  bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35)
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x7fffffff - 1
}
