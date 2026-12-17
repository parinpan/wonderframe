type Bezier = readonly [number, number, number, number]

/** Things ease out of rest and settle. Nothing bounces, nothing snaps. */
export const motion = {
  /** Cubic bezier control points. */
  curves: {
    settle: [0.22, 0.8, 0.24, 1],
    travel: [0.6, 0, 0.3, 1],
  } satisfies Record<string, Bezier>,
  enterSeconds: 0.6,
  sceneFadeSeconds: 0.4,
  clipBlendSeconds: 0.3,
} as const
