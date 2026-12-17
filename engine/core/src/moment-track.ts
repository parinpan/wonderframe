import type { Curve } from './action'
import type { Moment } from './scene-plan'

export type Report = (problem: string) => void

/** A movement with a beginning and an end, and how it gets from one to the other. */
export interface Movement extends Moment {
  readonly curve: Curve
}

/** A curve may still swing a little when its time is up, but this many times later it must have arrived. */
const LONG_AFTER = 10
const NEARLY = 0.001

/** How far a movement has got by a frame. It is nowhere until it begins, whatever its curve says. */
export function progressOf({ frame: start, length }: Moment, curve: Curve, frame: number): number {
  return frame <= start ? 0 : curve((frame - start) / length)
}

/** Movements of one thing, in order. Each must finish before the next begins. */
export class MomentTrack<M extends Movement> {
  private readonly moments: M[] = []

  constructor(
    private readonly name: string,
    private readonly report: Report,
  ) {}

  get all(): readonly M[] {
    return this.moments
  }

  get last(): M | undefined {
    return this.moments.at(-1)
  }

  /** The frame on which the last moment is over. */
  get end(): number {
    return this.last ? this.last.frame + this.last.length : 0
  }

  add(moment: M): void {
    const { name } = this
    const { frame, length, curve } = moment
    if (!(Number.isInteger(frame) && Number.isInteger(length) && frame >= 0 && length > 0)) {
      this.report(`${name} is told to move on frame ${frame} for ${length}; use whole frames, from 0`)
    } else if (frame < this.end) this.report(`${name} is told to move again before it has finished`)
    const arrived = curve(LONG_AFTER)
    if (!(Math.abs(arrived - 1) < NEARLY)) {
      this.report(`${name} moves along a curve that never arrives: long after 1 it gives ${arrived}, not 1`)
    }
    this.moments.push(moment)
  }
}
