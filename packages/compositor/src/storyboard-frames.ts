import type { CutShot } from '@wonderframe/core/production'

export const STORYBOARD_PANELS = 4

/** Early, then through the shot, ending on its last settled picture. */
export function storyboardFrames({ scene }: CutShot): number[] {
  const last = scene.durationInFrames - 4
  return Array.from({ length: STORYBOARD_PANELS }, (_, panel) =>
    Math.round((last * (panel + 0.15)) / (STORYBOARD_PANELS - 0.85)),
  )
}
