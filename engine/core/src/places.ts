import type { Place } from './action'
import type { Report } from './moment-track'
import type { WantedPlaces } from './scene-plan'
import { splitTarget } from './shot-cast'

/** Where parts of one shot are on every frame, as a renderer measured them. */
export interface MeasuredPlaces {
  readonly firstKey: number
  readonly tracks: Readonly<Record<string, readonly Place[]>>
}

const UNKNOWN: Place = [0, 0, 0]

/** Parts that something in the shot follows. Only a renderer knows where they are, so they are measured first. */
export class FollowedPlaces {
  private readonly targets = new Set<string>()
  private readonly follows: { readonly follower: string; readonly target: string }[] = []
  private late = 0

  constructor(
    private readonly measured: MeasuredPlaces | undefined,
    private readonly report: Report,
  ) {}

  /** Null when nothing is followed, or when all of it was measured. */
  wanted(keyedFrom: number): WantedPlaces | null {
    if (this.targets.size === 0 || this.measured) return null
    return { targets: [...this.targets].sort(), firstKey: keyedFrom - this.late }
  }

  /** How many frames before the first the scene must be played, for whoever follows late. */
  get lateFrames(): number {
    return this.measured ? 0 : this.late
  }

  of(target: string, lateFrames: number): (frame: number) => Place {
    this.targets.add(target)
    this.late = Math.max(this.late, Math.ceil(lateFrames))
    if (!this.measured) return () => UNKNOWN
    const { firstKey, tracks } = this.measured
    const track = tracks[target] ?? []
    let isReported = false
    return (frame) => {
      const place = track[Math.round(frame) - firstKey]
      if (place) return place
      if (!isReported) this.report(`"${target}" was not measured on frame ${frame}; ask for it with more lateFrames`)
      isReported = true
      return UNKNOWN
    }
  }

  /** Notes what one action followed, and what it moved. */
  note(followed: ReadonlySet<string>, moved: ReadonlySet<string>): void {
    for (const target of followed)
      for (const follower of moved) this.follows.push({ follower: memberOf(follower), target })
  }

  /** What is followed was measured standing still, so it may not itself follow. */
  refuseChains(): void {
    for (const { follower, target } of this.follows) {
      const isFollower = this.follows.some((other) => other.follower === memberOf(target))
      if (isFollower) this.report(`"${follower}" follows "${target}", which follows something itself`)
    }
  }
}

function memberOf(target: string): string {
  return splitTarget(target)[0]
}
