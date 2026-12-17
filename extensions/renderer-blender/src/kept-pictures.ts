import { join } from 'node:path'
import { type FramesShown, type KeptPictures, plateName, type Standing } from '@wonderframe/core'

/** The player that every compositor brings for numbered pictures. */
export const FRAMES = 'frames'

/** Frames of one version of a shot, in one quality. */
export interface Gathered {
  /** No two versions share it. */
  readonly version: string
  readonly folder: string
  readonly names: ReadonlySet<string>
}

interface Choice {
  readonly standing: Standing
  readonly from?: Gathered
  readonly frame?: number
}

/**
 * The best picture for every frame, of what was drawn before. Its own comes first, then the nearest of the same
 * shot, since that shows the staging as it is now. A picture of an older version is better than none.
 */
export function bestPictures(frames: number, current: readonly Gathered[], before: readonly Gathered[]): KeptPictures {
  const files: Record<string, string> = {}
  const shown: (string | null)[] = []
  const standing: Standing[] = []
  for (let frame = 0; frame < frames; frame++) {
    const choice = chooseFor(frame, current, before)
    standing.push(choice.standing)
    shown.push(fileOf(choice, files))
  }
  const data: FramesShown = { shown }
  return { source: { player: FRAMES, files, isKept: true, data }, standing }
}

function chooseFor(frame: number, current: readonly Gathered[], before: readonly Gathered[]): Choice {
  const exact = current.find(({ names }) => names.has(plateName(frame)))
  if (exact) return { standing: 'right', from: exact, frame }
  const nearby = nearest(frame, current)
  if (nearby) return { standing: 'nearby', ...nearby }
  const old = before.find(({ names }) => names.has(plateName(frame)))
  if (old) return { standing: 'old', from: old, frame }
  const nearlyOld = nearest(frame, before)
  return nearlyOld ? { standing: 'old', ...nearlyOld } : { standing: 'none' }
}

function nearest(frame: number, versions: readonly Gathered[]): { from: Gathered; frame: number } | undefined {
  const all = versions.flatMap((from) => [...from.names].map((name) => ({ from, frame: Number.parseInt(name, 10) })))
  return all.sort((one, other) => Math.abs(one.frame - frame) - Math.abs(other.frame - frame))[0]
}

/** Notes where the picture is, under a name that only this version of it has. */
function fileOf({ from, frame }: Choice, files: Record<string, string>): string | null {
  if (!from || frame === undefined) return null
  const name = `${from.version}-${plateName(frame)}`
  files[name] = join(from.folder, plateName(frame))
  return name
}
