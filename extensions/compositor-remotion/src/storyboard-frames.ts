export const STORYBOARD_PANELS = 4

/** Early, then through the shot, ending on its last settled picture. */
export function boardFrames(durationInFrames: number): number[] {
  const last = durationInFrames - 4
  return Array.from({ length: STORYBOARD_PANELS }, (_, panel) =>
    Math.round((last * (panel + 0.15)) / (STORYBOARD_PANELS - 0.85)),
  )
}
