import type { Place } from './action'
import type { WantedPlaces } from './cut'
import type { Report } from './moment-track'
import { splitTarget } from './names'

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

  /** Something is followed, and nobody has measured where it is. */
  get isUnmeasured(): boolean {
    return this.targets.size > 0 && !this.measured
  }

  /** What to measure, by whoever has it. */
  wanted(keyedFrom: number, layerOf: (target: string) => string): Record<string, WantedPlaces> {
    if (!this.isUnmeasured) return {}
    const firstKey = keyedFrom - this.late
    const byLayer = Map.groupBy([...this.targets].sort(), layerOf)
    return Object.fromEntries([...byLayer].map(([layer, targets]) => [layer, { targets, firstKey }]))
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
