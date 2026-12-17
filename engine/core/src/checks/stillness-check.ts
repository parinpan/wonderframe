import type { CutShot, Moment } from '../scene-plan'
import type { Finding, ShotCheck } from './shot-check'

/** Something must change often enough to hold the eye. */
export class StillnessCheck implements ShotCheck {
  constructor(private readonly longestSeconds: number) {}

  examine({ scene, activity }: CutShot): Finding[] {
    const seconds = longestQuiet(activity, scene.durationInFrames) / scene.fps
    if (seconds <= this.longestSeconds) return []
    const text = `${scene.id}: nothing happens for ${seconds.toFixed(1)} s; the limit is ${this.longestSeconds} s`
    return [{ check: 'stillness', text }]
  }
}

function longestQuiet(activity: readonly Moment[], duration: number): number {
  let quietSince = 0
  let longest = 0
  for (const { frame, length } of activity.toSorted((one, other) => one.frame - other.frame)) {
    longest = Math.max(longest, frame - quietSince)
    quietSince = Math.max(quietSince, frame + length)
  }
  return Math.max(longest, duration - quietSince)
}
