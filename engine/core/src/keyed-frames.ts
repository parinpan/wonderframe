import type { Curve } from './curves'
import type { Moment, Track } from './scene-plan'

/** Motion blur looks a little before and after each frame, so there are values there too. */
const KEYS_BEFORE = 1
const KEYS_AFTER = 2

/** Every frame that needs a value: all a viewer sees, and a few either side. */
export class KeyedFrames {
  readonly first = -KEYS_BEFORE

  constructor(private readonly durationInFrames: number) {}

  track(valueAt: (frame: number) => number): Track {
    const length = KEYS_BEFORE + this.durationInFrames + KEYS_AFTER
    return Array.from({ length }, (_, index) => valueAt(this.first + index))
  }

  /** How far a movement has got. */
  progress({ frame: start, length }: Moment, curve: Curve): Track {
    return this.track((frame) => curve((frame - start) / length))
  }

  /** The share of the shot that has passed. */
  elapsed(): Track {
    const last = this.durationInFrames + KEYS_AFTER - 1
    return this.track((frame) => (frame - this.first) / (last - this.first))
  }
}
