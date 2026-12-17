import type { Score } from './action'
import { NOWHERE } from './control-tracks'
import type { Report } from './moment-track'
import type { Followed } from './places'

/** Lets one verb write while it plays, and no longer. Whatever it asks for later would depend on when it was asked. */
export class OpenScore {
  readonly followed: Followed[] = []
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
    return {
      ...score,
      control: (target) => (this.mayWrite() ? score.control(target) : NOWHERE),
      place: (target, lateFrames) => (this.mayWrite() ? score.place(target, lateFrames) : () => [0, 0, 0]),
      label: (label) => {
        if (this.mayWrite()) score.label(label)
      },
      write: (title) => {
        if (this.mayWrite()) score.write(title)
      },
      penOf: (kind, target) => {
        const pen = this.mayWrite() ? score.penOf(kind, target) : undefined
        return pen && this.guardPen(pen)
      },
    }
  }

  private guardPen(pen: object): object {
    const guarded = Object.entries(pen).map(([name, write]) => [
      name,
      (...told: readonly unknown[]) => (this.mayWrite() ? write(...told) : undefined),
    ])
    return Object.fromEntries(guarded)
  }

  private mayWrite(): boolean {
    if (this.isClosed) this.report(`"${this.verb}" writes to the score after it was played`)
    return !this.isClosed
  }
}
