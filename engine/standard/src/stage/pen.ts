import type { Curve, Moment, Score } from '@wonderframe/core'
import { STAGE } from './plan'

/** What a verb can write on a stage: where the camera goes, and where the viewer looks. */
export interface StagePen {
  attend(on: string, moment: Moment, curve: Curve): void
  /** Travels to a new view. The eye goes along, unless something in the same beat sends it elsewhere. */
  travel(view: { readonly on: string; readonly framing: string }, moment: Moment, curve: Curve): void
  /** The control that shows what is inside or behind a part, and the position to run it to. */
  wayToReveal(target: string, style: string): { readonly target: string; readonly to: string } | undefined
}

/** The pen of the stage that has this part. Where there is none, that is reported. */
export function stagePen(score: Score, target: string): StagePen | undefined {
  // Only `layers/stage.ts` is a layer of this kind, and this is the pen it gives.
  return score.penOf(STAGE, target) as StagePen | undefined
}
