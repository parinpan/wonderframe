import {
  type Focus,
  type KeyedFrames,
  lookUp,
  type Moment,
  MomentTrack,
  type Movement,
  type Report,
} from '@wonderframe/core'
import type { StageCast } from './cast'
import type { StagePen } from './pen'
import type { CameraMove, Framing, Travelling } from './plan'

type Curved<M extends Focus> = M & Movement

/** A place to stand until a person asks for one that the profile has. */
const NOWHERE: Framing = { around: 0, above: 0, focal: 1, fstop: 1, fill: 1 }

const AT_ONCE: Movement = { frame: 0, length: 1, curve: () => 1 }

/** What one beat tells the viewer's eye. It follows the camera, unless anything in the beat directs it. */
interface Glances {
  readonly directed: Curved<Focus>[]
  readonly along: Curved<Focus>[]
}

/** Where the camera goes on one stage, and where the viewer looks. */
export class StageTracks {
  private readonly camera: MomentTrack<Curved<CameraMove>>
  private readonly glances: Glances[] = []

  constructor(
    private readonly opening: { readonly on: string; readonly framing: string },
    private readonly cast: StageCast,
    private readonly framings: Readonly<Record<string, Framing>>,
    private readonly report: Report,
  ) {
    this.camera = new MomentTrack('the camera', report)
    this.travel({ ...AT_ONCE, ...opening })
  }

  /** For the actions of one beat. */
  pen(): StagePen {
    const glances: Glances = { directed: [], along: [] }
    this.glances.push(glances)
    return {
      attend: (on, moment, curve) => {
        this.cast.requireAnchor(on)
        glances.directed.push({ ...moment, on, curve })
      },
      travel: ({ on, framing }, moment, curve) => {
        this.travel({ ...moment, on, framing, curve })
        glances.along.push({ ...moment, on, curve })
      },
      wayToReveal: (target, style) => this.cast.wayToReveal(target, style),
    }
  }

  /** Every view and glance, in order. */
  settle(): SettledTracks {
    const attention = new MomentTrack<Curved<Focus>>('attention', this.report)
    for (const { directed, along } of this.glances) {
      for (const glance of directed.length > 0 ? directed : along) attention.add(glance)
    }
    // Until told otherwise, the viewer looks where the camera does.
    const opening = attention.all[0]?.frame === 0 ? [] : [{ ...AT_ONCE, on: this.opening.on }]
    return new SettledTracks(this.camera.all, [...opening, ...attention.all])
  }

  private travel({ framing: name, ...move }: Curved<Focus> & { readonly framing: string }): void {
    this.cast.requireAnchor(move.on)
    const framing = lookUp(this.framings, name)
    if (!framing) this.report(`the profile has no framing "${name}"`)
    this.camera.add({ ...move, framing: framing ?? NOWHERE })
  }
}

export class SettledTracks {
  constructor(
    private readonly camera: readonly Curved<CameraMove>[],
    private readonly attention: readonly Curved<Focus>[],
  ) {}

  /** Camera moves after the opening. A glance is nothing that a viewer sees happen. */
  get happenings(): Moment[] {
    return this.camera.slice(1).map(({ frame, length }) => ({ frame, length }))
  }

  get end(): number {
    return Math.max(...[...this.camera, ...this.attention].map(({ frame, length }) => frame + length))
  }

  get views(): Focus[] {
    return this.camera.map(asFocus)
  }

  get subjects(): Focus[] {
    return this.attention.map(asFocus)
  }

  /** With how far each has got on every keyed frame. */
  play(frames: KeyedFrames): { camera: Travelling<CameraMove>[]; attention: Travelling<Focus>[] } {
    const travelling =
      <M extends Focus>(name: string) =>
      ({ curve, ...moment }: Curved<M>, index: number) => ({
        ...moment,
        progress: index === 0 ? frames.track(name, () => 1) : frames.progress(name, moment, curve),
      })
    return {
      camera: this.camera.map(travelling<CameraMove>('the camera')),
      attention: this.attention.map(travelling<Focus>('attention')),
    }
  }
}

function asFocus({ frame, length, on }: Focus): Focus {
  return { frame, length, on }
}
