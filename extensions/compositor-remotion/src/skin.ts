import type { CutShot, Style, Survey } from '@wonderframe/core'
import type { ComponentType } from 'react'

export interface CaptionsProps {
  readonly shot: CutShot
  readonly style: Style
}

export interface LabelsProps {
  readonly shot: CutShot
  readonly survey: Survey
  readonly style: Style
  /** Within the shot. Passed in, because a storyboard shows several at once. */
  readonly frame: number
}

/** What a profile draws over the plates. `kit` has parts to build one from. */
export interface Skin {
  readonly Captions: ComponentType<CaptionsProps>
  /** Must draw each label where `layOutLabels` puts it, because that is what was checked. */
  readonly Labels: ComponentType<LabelsProps>
  /** Over every plate and under every word. */
  readonly Finish: ComponentType<{ readonly style: Style }>
}
