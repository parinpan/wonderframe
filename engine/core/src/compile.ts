import { WfError } from './errors'
import { FrameClock } from './frames'
import type { WorkUnit } from './keys'
import { type Loaded, type ResolvedTree, resolve } from './resolve'

export interface CompiledShot {
  readonly id: string
  readonly from: number
  readonly frames: number
  readonly tree: ResolvedTree
}

export interface CompiledPlan {
  readonly project: string
  readonly fps: number
  readonly frames: number
  readonly shots: readonly CompiledShot[]
}

/** A project turned into whole frames, with every shot resolved. */
export function compile(loaded: Loaded): CompiledPlan {
  const { project } = loaded
  const whole = resolve(loaded)
  const clock = new FrameClock(whole.format.fps)
  const ids = project.shots.map(({ id }) => id)
  const twice = ids.find((id, at) => ids.indexOf(id) !== at)
  if (twice) throw new WfError('WF-E-AMBIGUOUS', `${project.id} has two shots called "${twice}"`)
  let from = 0
  const shots = project.shots.map((shot) => {
    const frames = clock.lasting(shot.seconds)
    const compiled = { id: shot.id, from, frames, tree: resolve(loaded, shot.id) }
    from += frames
    return compiled
  })
  return { project: project.id, fps: whole.format.fps, frames: from, shots }
}

export type { WorkUnit }
