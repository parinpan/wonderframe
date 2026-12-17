/**
 * The vertical frame. The safe area is the strictest overlap of published ad
 * guidance for TikTok, Reels and Shorts (checked December 2026); see
 * docs/art-direction.md for each platform's figures.
 */
export const verticalFrame = {
  width: 1080,
  height: 1920,
  fps: 30,
  safeArea: { left: 120, top: 288, width: 768, height: 960 },
} as const

export const verticalType = {
  captionPx: 62,
  captionWeight: 720,
  captionLineHeight: 1.12,
  notePx: 30,
} as const

/** Film finish, applied once, over every plate. */
export const finish = { grain: 0.055, vignette: 0.34 } as const
