import type { Curve } from './action'
import type { Moment, Track } from './scene-plan'

/** Motion blur looks a little before and after each frame, so there are values there too. */
const KEYS_BEFORE = 1
const KEYS_AFTER = 2

/** Every frame that needs a value: all a viewer sees, and a few either side. */
export class KeyedFrames {
  /** `lateFrames` adds as many at the start. `isBackwards` asks for them in the opposite order. */
  constructor(
    private readonly durationInFrames: number,
    private readonly options: { readonly lateFrames: number; readonly isBackwards: boolean },
  ) {}

  get first(): number {
    return -KEYS_BEFORE - this.options.lateFrames
  }

  track(valueAt: (frame: number) => number): Track {
    const length = this.durationInFrames + KEYS_AFTER - this.first
    const { isBackwards } = this.options
    const values = Array.from({ length }, (_, index) =>
      valueAt(this.first + (isBackwards ? length - 1 - index : index)),
    )
    return isBackwards ? values.reverse() : values
  }

  /** How far a movement has got. */
  progress({ frame: start, length }: Moment, curve: Curve): Track {
    return this.track((frame) => curve((frame - start) / length))
  }

  /** The share of the shot that has passed. */
  elapsed(): Track {
    const last = this.durationInFrames + KEYS_AFTER - 1
    return this.track((frame) => (frame + KEYS_BEFORE) / (last + KEYS_BEFORE))
  }
}
