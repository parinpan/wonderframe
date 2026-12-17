import type { ControlPen, Curve, ValueAt } from './action'
import type { Driver } from './catalogue'
import type { KeyedFrames } from './keyed-frames'
import { MomentTrack, type Report } from './moment-track'
import { lookUp } from './names'
import type { Moment, Track as Values } from './scene-plan'

/** A control, and what it is called in this shot: `gate.slide`. */
export interface Control {
  readonly target: string
  readonly driver: Driver
}

interface Move extends Moment {
  readonly from: number
  readonly to: number
  readonly curve: Curve
}

interface Track {
  readonly driver: Driver
  readonly start: number
  readonly moves: MomentTrack<Move>
  readonly layers: ValueAt[]
}

/** For a control that does not exist, which has been reported already. */
const NOWHERE: ControlPen = { seconds: 1, ease: 'settle', at: () => 0, move: () => undefined, layer: () => undefined }

/** Every control in a shot: where it rests, every move it makes, and everything layered on top. */
export class ControlTracks {
  private readonly tracks: ReadonlyMap<string, Track>
  private readonly happenings: Moment[] = []

  constructor(
    controls: readonly Control[],
    begin: Readonly<Record<string, string>>,
    private readonly report: Report,
  ) {
    this.tracks = new Map(
      controls.map(({ target, driver }) => [
        target,
        {
          driver,
          start: this.positionOf(target, driver, begin[target] ?? driver.start),
          moves: new MomentTrack<Move>(`"${target}"`, report),
          layers: [],
        },
      ]),
    )
    for (const target of Object.keys(begin)) this.find(target)
  }

  /** When a viewer sees something change. */
  get moments(): Moment[] {
    const moves = [...this.tracks.values()].flatMap(({ moves }) => moves.all)
    return [...moves, ...this.happenings].map(({ frame, length }) => ({ frame, length }))
  }

  get end(): number {
    return Math.max(0, ...this.moments.map(({ frame, length }) => frame + length))
  }

  /** What an action writes with. A control that does not exist is reported, and writing to it does nothing. */
  pen(target: string): ControlPen {
    const track = this.find(target)
    if (!track) return NOWHERE
    const { driver, start, moves, layers } = track
    return {
      seconds: driver.seconds,
      ease: driver.ease,
      at: (position) => this.positionOf(target, driver, position),
      move: (move) => moves.add({ ...move, from: moves.last?.to ?? start }),
      layer: (valueAt, happens) => {
        if (driver.mix === 'exclusive')
          this.report(`"${target}" does one thing at a time, so nothing can be layered on it`)
        layers.push(valueAt)
        if (happens) this.happenings.push(happens)
      },
    }
  }

  /** Where each control stands on every keyed frame. */
  play(frames: KeyedFrames, durationInFrames: number): Map<string, Values> {
    const shot = { durationInFrames }
    const played = new Map<string, Values>()
    for (const [target, { driver, start, moves, layers }] of this.tracks) {
      const values = frames.track((frame) => {
        const moved = moves.all.reduce((sum, move) => sum + distanceAt(move, frame), 0)
        return layers.reduce(
          (value, layer) => (driver.mix === 'multiply' ? value * layer(frame, shot) : value + layer(frame, shot)),
          start + moved,
        )
      })
      const missing = values.findIndex((value) => !Number.isFinite(value))
      if (missing >= 0) this.report(`"${target}" has no value on frame ${frames.first + missing}`)
      played.set(target, values)
    }
    return played
  }

  /** True when something has written to it. */
  isMoved(target: string): boolean {
    const track = this.tracks.get(target)
    return track !== undefined && track.moves.all.length + track.layers.length > 0
  }

  private find(target: string): Track | undefined {
    const track = this.tracks.get(target)
    if (!track) this.report(`"${target}" is not a control`)
    return track
  }

  private positionOf(target: string, { positions }: Driver, position: string): number {
    const value = lookUp(positions, position)
    if (value !== undefined) return value
    this.report(`"${target}" has no position "${position}"; it has ${Object.keys(positions).join(', ')}`)
    return 0
  }
}

/** How much one move has added by a frame. */
function distanceAt({ frame: start, length, from, to, curve }: Move, frame: number): number {
  return (to - from) * curve((frame - start) / length)
}
