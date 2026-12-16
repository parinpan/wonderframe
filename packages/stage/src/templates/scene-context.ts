import type { SceneTiming } from '@wonderframe/core'
import type { Performance } from '../choreography/performance'

/** Everything a template may know besides its own props. Frames are scene-relative. */
export interface SceneContext {
  readonly frame: number
  readonly durationInFrames: number
  readonly cueFrames: SceneTiming['cueFrames']
  readonly performance: Performance
  /** True when the scene cuts straight on from the last, so props are already in place. */
  readonly continuesShot: boolean
}

export function cueFrame(scene: SceneContext, cue: string): number {
  const frame = scene.cueFrames[cue]
  if (frame === undefined) throw new Error(`this scene's narration must mark a {${cue}} cue`)
  return frame
}
