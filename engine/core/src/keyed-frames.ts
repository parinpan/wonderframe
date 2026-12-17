import type { Curve } from './action'
import { progressOf, type Report } from './moment-track'
import type { Moment, Track } from './scene-plan'

/** Motion blur looks a little before and after each frame, so there are values there too. */
const KEYS_BEFORE = 1
const KEYS_AFTER = 2

export interface KeyedFrameOptions {
  /** As many more at the start, for whoever follows late. */
  readonly lateFrames: number
  /** Asks for them in the opposite order. */
  readonly isBackwards: boolean
  /** Something is still to be measured, so a value that makes no sense yet says nothing. */
  readonly isGuess: boolean
}

/** Every frame that needs a value: all a viewer sees, and a few either side. */
export class KeyedFrames {
  constructor(
    private readonly durationInFrames: number,
    private readonly options: KeyedFrameOptions,
    private readonly report: Report,
  ) {}

  get first(): number {
    return -KEYS_BEFORE - this.options.lateFrames
  }

  /** `name` is for saying what went wrong. */
  track(name: string, valueAt: (frame: number) => number): Track {
    const { first } = this
    const length = this.durationInFrames + KEYS_AFTER - first
    const { isBackwards } = this.options
    const failures: string[] = []
    const values = Array.from({ length }, (_, index) => {
      const frame = first + (isBackwards ? length - 1 - index : index)
      const value = attempt(valueAt, frame)
      if (typeof value === 'number') return value
      failures.push(`"${name}" ${value.trouble} on frame ${frame}`)
      return 0
    })
    const [failure] = failures
    if (failure && !this.options.isGuess) this.report(failure)
    return isBackwards ? values.reverse() : values
  }

  /** How far a movement has got. */
  progress(name: string, moment: Moment, curve: Curve): Track {
    return this.track(name, (frame) => progressOf(moment, curve, frame))
  }

  /** The share of the shot that has passed. */
  elapsed(): Track {
    const last = this.durationInFrames + KEYS_AFTER - 1
    return this.track('time', (frame) => (frame + KEYS_BEFORE) / (last + KEYS_BEFORE))
  }
}

function attempt(valueAt: (frame: number) => number, frame: number): number | { readonly trouble: string } {
  try {
    const value = valueAt(frame)
    return Number.isFinite(value) ? value : { trouble: 'has no value' }
  } catch (error) {
    return { trouble: `fails ("${error instanceof Error ? error.message : error}")` }
  }
}
