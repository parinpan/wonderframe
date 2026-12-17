import type { StagePen } from './action'
import type { KeyedFrames } from './keyed-frames'
import { MomentTrack, type Movement, type Report } from './moment-track'
import type { AttentionMoment, CameraMove, Moment, Travelling } from './scene-plan'
import type { ShotCast } from './shot-cast'

type Curved<M extends Moment> = M & Movement

const AT_ONCE: Movement = { frame: 0, length: 1, curve: () => 1 }

/** Where the camera goes in one shot, and where the viewer looks. */
export class StageTracks {
  private readonly camera: MomentTrack<Curved<CameraMove>>
  private readonly attention: MomentTrack<Curved<AttentionMoment>>

  constructor(
    private readonly opening: { readonly on: string; readonly framing: string },
    private readonly cast: ShotCast,
    private readonly framings: readonly string[],
    private readonly report: Report,
  ) {
    this.camera = new MomentTrack('the camera', report)
    this.attention = new MomentTrack('attention', report)
    this.travel({ ...AT_ONCE, ...opening })
  }

  /** Camera moves after the opening. */
  get moments(): Moment[] {
    return this.camera.all.slice(1).map(({ frame, length }) => ({ frame, length }))
  }

  get end(): number {
    return Math.max(this.camera.end, this.attention.end)
  }

  /** One beat's actions write to the stage together, because the eye follows the camera only if none of them directs it. */
  direct(play: (pen: StagePen) => void): void {
    const along: Curved<AttentionMoment>[] = []
    let isEyeDirected = false
    play({
      attend: (on, moment, curve) => {
        isEyeDirected = true
        this.look({ ...moment, on, curve })
      },
      travel: ({ on, framing }, moment, curve) => {
        this.travel({ ...moment, on, framing, curve })
        along.push({ ...moment, on, curve })
      },
      wayToReveal: (target, style) => this.cast.wayToReveal(target, style),
    })
    if (!isEyeDirected) for (const glance of along) this.look(glance)
  }

  /** Every view and glance, with how far each has got on every keyed frame. */
  play(frames: KeyedFrames): { camera: Travelling<CameraMove>[]; attention: Travelling<AttentionMoment>[] } {
    const travelling =
      <M extends Moment>(name: string) =>
      ({ curve, ...moment }: Curved<M>, index: number) => ({
        ...moment,
        progress: index === 0 ? frames.track(name, () => 1) : frames.progress(name, moment, curve),
      })
    return {
      camera: this.camera.all.map(travelling<CameraMove>('the camera')),
      attention: this.attentionFromTheStart().map(travelling<AttentionMoment>('attention')),
    }
  }

  /** Until told otherwise, the viewer looks where the camera does. */
  private attentionFromTheStart(): readonly Curved<AttentionMoment>[] {
    const moments = this.attention.all
    if (moments[0]?.frame === 0) return moments
    return [{ ...AT_ONCE, on: this.opening.on }, ...moments]
  }

  private look(glance: Curved<AttentionMoment>): void {
    this.cast.requireAnchor(glance.on)
    this.attention.add(glance)
  }

  private travel(move: Curved<CameraMove>): void {
    this.cast.requireAnchor(move.on)
    if (!this.framings.includes(move.framing)) this.report(`the profile has no framing "${move.framing}"`)
    this.camera.add(move)
  }
}
