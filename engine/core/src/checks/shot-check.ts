import type { CutShot } from '../cut'
import type { Sight } from '../sight'

export interface Finding {
  /** The name a shot uses to allow it. */
  readonly check: string
  readonly text: string
}

/** One way a shot can fail to read. */
export interface ShotCheck {
  examine(shot: CutShot, sight: Sight): Finding[]
}
