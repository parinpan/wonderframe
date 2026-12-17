import type { ControlPen, ValueAt } from './action'
import type { Moment, Track as Values } from './cut'
import type { KeyedFrames } from './keyed-frames'
import { MomentTrack, type Movement, progressOf, type Report } from './moment-track'
import { lookUp } from './names'
import type { ControlDefinition } from './resource'
import type { Assume } from './shared-default'

/** A control, and what it is called in this shot: `gate.slide`. */
export interface Control extends ControlDefinition {
  readonly target: string
  /** The position that changes nothing, where it has one. It is nobody's taste, so it needs no reason. */
  readonly rest?: string
}

interface Move extends Movement {
  readonly from: number
  readonly to: number
}

interface Track {
  readonly control: Control
  readonly start: number
  readonly moves: MomentTrack<Move>
  readonly layers: ValueAt[]
}

const USUAL = { start: 'the start', seconds: 'the usual time', curve: 'the usual curve' }

/** For a control that cannot be written to, which has been reported already. */
export const NOWHERE: ControlPen = {
  seconds: undefined,
  curve: undefined,
  at: () => 0,
  move: () => undefined,
  layer: () => undefined,
}

/** Every control in a shot: where it rests, every move it makes, and everything layered on top. */
export class ControlTracks {
  private readonly tracks: ReadonlyMap<string, Track>
  private readonly happenings: Moment[] = []

  constructor(
    controls: readonly Control[],
    begin: Readonly<Record<string, string>>,
    private readonly report: Report,
    private readonly assume: Assume,
  ) {
    const names = controls.map(({ target }) => target)
    for (const target of new Set(names.filter((name, index) => names.indexOf(name) !== index))) {
      report(`two controls are called "${target}"`)
    }
    this.tracks = new Map(
      controls.map((control) => [
        control.target,
        {
          control,
          start: this.startOf(control, begin[control.target]),
          moves: new MomentTrack<Move>(`"${control.target}"`, report),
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
    const { control, start, moves, layers } = track
    const usual = <Name extends 'seconds' | 'curve'>(name: Name) => this.usual(control, name)
    return {
      // Looked up only when somebody asks, because asking is leaning on it.
      get seconds() {
        return usual('seconds')
      },
      get curve() {
        return usual('curve')
      },
      at: (position) => this.positionOf(control, position),
      move: (move) => moves.add({ ...move, from: moves.last?.to ?? start }),
      layer: (valueAt, happens) => {
        if (control.mix === 'exclusive')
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
    for (const [target, { control, start, moves, layers }] of this.tracks) {
      const values = frames.track(target, (frame) => {
        const moved = moves.all.reduce((sum, move) => sum + distanceAt(move, frame), 0)
        return layers.reduce(
          (value, layer) => (control.mix === 'multiply' ? value * layer(frame, shot) : value + layer(frame, shot)),
          start + moved,
        )
      })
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

  private startOf(control: Control, told: string | undefined): number {
    const start = told ?? control.rest ?? this.usual(control, 'start')
    if (start !== undefined) return this.positionOf(control, start)
    this.report(`nothing says where "${control.target}" begins; add it to the shot's "begin"`)
    return 0
  }

  /** What it does for a film that says nothing, if it has a default. */
  private usual<Name extends 'start' | 'seconds' | 'curve'>(
    { target, default: shared }: Control,
    name: Name,
  ): NonNullable<Control['default']>[Name] {
    const value = shared?.[name]
    if (shared && value !== undefined) this.assume({ what: `${USUAL[name]} of "${target}"`, approved: shared.approved })
    return value
  }

  private positionOf({ target, positions }: Control, position: string): number {
    const value = lookUp(positions, position)
    if (value !== undefined) return value
    this.report(`"${target}" has no position "${position}"; it has ${Object.keys(positions).join(', ')}`)
    return 0
  }
}

/** How much one move has added by a frame. */
function distanceAt(move: Move, frame: number): number {
  return (move.to - move.from) * progressOf(move, move.curve, frame)
}
