import type { CutShot } from '../scene-plan'
import type { Survey } from '../survey'

export interface Finding {
  /** The name a shot uses to allow it. */
  readonly check: string
  readonly text: string
}

/** One way a shot can fail to read. */
export interface ShotCheck {
  examine(shot: CutShot, survey: Survey): Finding[]
}
