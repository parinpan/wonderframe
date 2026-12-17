export const STORYBOARD_PANELS = 4
/** The first panel comes this far into its share of the shot, once something is there to see. */
const INTO_THE_SHOT = 0.15
/** The last one comes this many frames before the end, once everything has settled. */
const BEFORE_THE_END = 4

/** Early, then through the shot, ending on its last settled picture. */
export function boardFrames(durationInFrames: number): number[] {
  const last = durationInFrames - BEFORE_THE_END
  return Array.from({ length: STORYBOARD_PANELS }, (_, panel) =>
    Math.round((last * (panel + INTO_THE_SHOT)) / (STORYBOARD_PANELS - 1 + INTO_THE_SHOT)),
  )
}
