import type { Moment } from './scene-plan'

export type Report = (problem: string) => void

/** Moments of one kind, in order. Each must finish before the next begins. */
export class MomentTrack<M extends Moment> {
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
    if (moment.frame < this.end) this.report(`${this.name} is told to move again before it has finished`)
    this.moments.push(moment)
  }
}
