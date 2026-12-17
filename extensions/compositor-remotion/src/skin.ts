import type { Captions, FilmStyle, LabelBox, TitleBox } from '@wonderframe/core'
import type { ComponentType } from 'react'

export interface CaptionsProps {
  readonly captions: Captions
  readonly style: FilmStyle
  /** Within the shot. */
  readonly frame: number
}

export interface LabelsProps {
  readonly labels: readonly LabelBox[]
  readonly style: FilmStyle
  /** Within the shot. Passed in, because a storyboard shows several at once. */
  readonly frame: number
}

export interface TitlesProps {
  readonly titles: readonly TitleBox[]
  readonly style: FilmStyle
  /** Within the shot. */
  readonly frame: number
}

/** What a profile draws over the pictures. It times how words enter and leave, never when they are due. `kit` has parts to build one from. */
export interface Skin {
  readonly Captions: ComponentType<CaptionsProps>
  /** Must draw each label inside its own box, because that is what was checked. */
  readonly Labels: ComponentType<LabelsProps>
  /** Words on their own. Needed only by a profile that says how titles look. Each must stay in its own box. */
  readonly Titles?: ComponentType<TitlesProps>
  /** Over every picture and under every word. */
  readonly Finish: ComponentType<{ readonly style: FilmStyle }>
}
