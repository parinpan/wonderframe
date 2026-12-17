/** Leaves and arrives gently. */
export default function settle(share: number): number {
  const t = Math.max(0, Math.min(1, share))
  return t * t * t * (t * (6 * t - 15) + 10)
}
