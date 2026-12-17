import type { Driver } from './catalogue'
import type { FrameClock } from './frame-clock'
import { MomentTrack, type Report } from './moment-track'
import type { DriverMove, DriverTrack } from './scene-plan'
import { type ShotCast, splitTarget } from './shot-cast'

interface Track {
  readonly driver: Driver
  readonly start: number
  readonly moves: MomentTrack<DriverMove>
}

interface MoveOrder {
  readonly target: string
  readonly to: string
  readonly frame: number
  readonly seconds: number | undefined
}

/** Every control of every cast member, from where it rests through every move. */
export class ControlTracks {
  private readonly tracks: ReadonlyMap<string, Track>

  constructor(
    cast: ShotCast,
    begin: Readonly<Record<string, string>>,
    private readonly clock: FrameClock,
    private readonly report: Report,
  ) {
    this.tracks = new Map(
      cast.controls.map(({ target, driver }) => [
        target,
        {
          driver,
          start: this.valueOf(target, driver, begin[target] ?? driver.start),
          moves: new MomentTrack<DriverMove>(`"${target}"`, report),
        },
      ]),
    )
    for (const target of Object.keys(begin)) this.find(target)
  }

  get moves(): DriverMove[] {
    return [...this.tracks.values()].flatMap(({ moves }) => moves.all)
  }

  get end(): number {
    return Math.max(0, ...[...this.tracks.values()].map(({ moves }) => moves.end))
  }

  move({ target, to, frame, seconds }: MoveOrder): void {
    const track = this.find(target)
    if (!track) return
    const { driver, start, moves } = track
    moves.add({
      frame,
      length: this.clock.lasting(seconds ?? driver.seconds),
      from: moves.last?.to ?? start,
      to: this.valueOf(target, driver, to),
      ease: driver.ease,
    })
  }

  /** Grouped the way a scene plan wants them: cast member, then control. */
  toPlan(): Record<string, Record<string, DriverTrack>> {
    const plan: Record<string, Record<string, DriverTrack>> = {}
    for (const [target, { start, moves }] of this.tracks) {
      const [alias, name] = splitTarget(target)
      plan[alias] = { ...plan[alias], [name]: { start, moves: moves.all } }
    }
    return plan
  }

  private find(target: string): Track | undefined {
    const track = this.tracks.get(target)
    if (!track) this.report(`"${target}" is not a control`)
    return track
  }

  private valueOf(target: string, { positions }: Driver, position: string): number {
    const value = positions[position]
    if (value !== undefined) return value
    this.report(`"${target}" has no position "${position}"; it has ${Object.keys(positions).join(', ')}`)
    return 0
  }
}
