import { motion } from '@wonderframe/style'
import { Easing, interpolate } from 'remotion'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** 0 to 1 between two frames, eased by one of the house curves. */
export function ease(
  frame: number,
  from: number,
  to: number,
  curve: 'settle' | 'travel' | 'steady' = 'settle',
): number {
  const easing = curve === 'steady' ? Easing.linear : Easing.bezier(...motion.curves[curve])
  return interpolate(frame, [from, to], [0, 1], { ...clamp, easing })
}
