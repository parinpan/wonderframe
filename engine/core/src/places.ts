import type { Place } from './action'
import type { WantedPlaces } from './cut'
import type { Report } from './moment-track'
import { ownerOf } from './names'

/** Where parts of one shot are on every frame, as a renderer measured them. */
export interface MeasuredPlaces {
  readonly firstKey: number
  readonly tracks: Readonly<Record<string, readonly Place[]>>
}

const UNKNOWN: Place = [0, 0, 0]
/** No name holds a space, so nothing else can look like this. */
const FROM = ' from '

const partOf = (wanted: string): string => wanted.split(FROM)[0] ?? ''

export interface Following {
  readonly lateFrames: number
  readonly seenFrom: string | undefined
}

export interface Followed {
  readonly target: string
  readonly seenFrom: string | undefined
}

/** Parts that something in the shot follows. Only a renderer knows where they are, so they are measured first. */
export class FollowedPlaces {
  private readonly targets = new Set<string>()
  private readonly follows: (Followed & { readonly follower: string })[] = []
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
    const byLayer = Map.groupBy([...this.targets].sort(), (wanted) => layerOf(partOf(wanted)))
    return Object.fromEntries([...byLayer].map(([layer, targets]) => [layer, { targets, firstKey }]))
  }

  /** How many frames before the first the scene must be played, for whoever follows late. */
  get lateFrames(): number {
    return this.measured ? 0 : this.late
  }

  /** `seenFrom` is a member to see it from: where it was put, turned and sized as it is, however it poses. */
  of(part: string, { lateFrames, seenFrom }: Following): (frame: number) => Place {
    const target = seenFrom === undefined ? part : `${part}${FROM}${seenFrom}`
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

  /** Notes what one action followed, from where, and what it moved. */
  note(followed: readonly Followed[], moved: ReadonlySet<string>): void {
    for (const each of followed)
      for (const follower of moved) this.follows.push({ ...each, follower: ownerOf(follower) })
  }

  /**
   * What is followed was measured while nothing followed yet. So it may not follow, nor stand on what does, and nor may
   * whoever it is seen from stand on that. `under` lists what a member stands on, and what that stands on.
   */
  refuseChains(under: (member: string) => readonly string[]): void {
    const followers = new Set(this.follows.map(({ follower }) => follower))
    for (const { follower, target, seenFrom } of this.follows) {
      const its = ownerOf(target)
      if (followers.has(its)) this.report(`"${follower}" follows "${target}", which follows something itself`)
      for (const member of seenFrom === undefined ? [its] : [its, seenFrom]) {
        const carrier = under(member).find((name) => followers.has(name))
        if (carrier)
          this.report(`"${follower}" follows "${target}", but "${member}" rides on "${carrier}", which follows`)
      }
    }
  }
}
