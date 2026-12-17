import type { Captions, LabelBox, Style } from '@wonderframe/core'
import type { ComponentType } from 'react'

export interface CaptionsProps {
  readonly captions: Captions
  readonly style: Style
  /** Within the shot. */
  readonly frame: number
}

export interface LabelsProps {
  readonly labels: readonly LabelBox[]
  readonly style: Style
  /** Within the shot. Passed in, because a storyboard shows several at once. */
  readonly frame: number
}

/** What a profile draws over the plates. It times how words enter and leave, never when they are due. `kit` has parts to build one from. */
export interface Skin {
  readonly Captions: ComponentType<CaptionsProps>
  /** Must draw each label inside its own box, because that is what was checked. */
  readonly Labels: ComponentType<LabelsProps>
  /** Over every plate and under every word. */
  readonly Finish: ComponentType<{ readonly style: Style }>
}
