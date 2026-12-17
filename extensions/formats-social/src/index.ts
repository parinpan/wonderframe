import type { Format } from '@wonderframe/core'

/** One picture that is safe on TikTok, Reels and Shorts: the strictest overlap of their guidance. See the README. */
export const verticalSocial: Format = {
  id: 'vertical-social',
  width: 1080,
  height: 1920,
  fps: 30,
  safeArea: { left: 120, top: 288, width: 768, height: 960 },
}

/** Ordinary widescreen, with the 5% margins broadcasters use for titles. */
export const landscapeHd: Format = {
  id: 'landscape-hd',
  width: 1920,
  height: 1080,
  fps: 30,
  safeArea: { left: 96, top: 54, width: 1728, height: 972 },
}
