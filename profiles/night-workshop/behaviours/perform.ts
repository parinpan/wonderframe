import type { Score, ValueAt } from '@wonderframe/core'
import acting from './acting.json'

/** What each of Pip's controls is given. Sizes say how much larger than usual, and everything else how far from rest. */
export type Pose = Readonly<Record<string, number>>

/** These are multiplied, and rest at 1. */
const SIZES = new Set(['body-breadth', 'body-depth', 'body-height', 'smile-size'])

/** Holds a pose by some changing amount, on top of whatever else he does. */
export function hold(score: Score, who: string, pose: Pose, amount: ValueAt): void {
  for (const [control, by] of Object.entries(pose)) {
    const rests = SIZES.has(control) ? 1 : 0
    score.control(`${who}.${control}`).layer((frame, shot) => rests + by * amount(frame, shot))
  }
}

/** Both lids, as a pose. */
export const lids = (by: number): Pose => ({ 'lid-l-shut': by, 'lid-r-shut': by })

/** How far shut a blink is, some frames after it began: shut fast, open slower. */
export function blinkOf(score: Score): (since: number) => number {
  const shutting = score.framesFor(acting.blink.shutSeconds)
  const opening = score.framesFor(acting.blink.openSeconds)
  return (since) => {
    if (since < 0 || since >= shutting + opening) return 0
    return since < shutting ? since / shutting : 1 - (since - shutting) / opening
  }
}
