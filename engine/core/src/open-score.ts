import type { Score } from './action'
import { NOWHERE } from './control-tracks'
import type { Report } from './moment-track'

/** Lets one verb write while it plays, and no longer. Whatever it asks for later would depend on when it was asked. */
export class OpenScore {
  readonly followed = new Set<string>()
  readonly moved = new Set<string>()
  private isClosed = false

  constructor(
    private readonly verb: string,
    private readonly report: Report,
  ) {}

  /** Plays the verb, then closes. A verb that fails is named, because only its author can mend it. */
  close(play: () => unknown): void {
    try {
      if (play() instanceof Promise) this.report(`"${this.verb}" waits for something, and a verb may not`)
    } catch (error) {
      this.report(`"${this.verb}" fails: ${error instanceof Error ? error.message : error}`)
    }
    this.isClosed = true
  }

  guard(score: Score): Score {
    const { stage } = score
    return {
      ...score,
      control: (target) => (this.mayWrite() ? score.control(target) : NOWHERE),
      place: (target, lateFrames) => (this.mayWrite() ? score.place(target, lateFrames) : () => [0, 0, 0]),
      label: (label) => {
        if (this.mayWrite()) score.label(label)
      },
      stage: {
        attend: (...told) => {
          if (this.mayWrite()) stage.attend(...told)
        },
        travel: (...told) => {
          if (this.mayWrite()) stage.travel(...told)
        },
        wayToReveal: (...asked) => stage.wayToReveal(...asked),
      },
    }
  }

  private mayWrite(): boolean {
    if (this.isClosed) this.report(`"${this.verb}" writes to the score after it was played`)
    return !this.isClosed
  }
}
