import type { Profile } from '@wonderframe/core/production'

/** The Night Workshop: a puppet film shot by lamplight. See docs/art-direction.md. */
export const nightWorkshop: Profile = {
  id: 'night-workshop',
  version: '1.0.0',
  status: 'provisional',
  blenderPackage: 'night_workshop',
  framings: ['wide', 'hero', 'explain', 'detail'],
  frame: {
    width: 1080,
    height: 1920,
    fps: 30,
    // The strictest overlap of TikTok, Reels and Shorts guidance, December 2026.
    safeArea: { left: 120, top: 288, width: 768, height: 960 },
  },
  pacing: {
    leadSeconds: 0.25,
    tailSeconds: 0.55,
    anticipationSeconds: 0.15,
    labelSeconds: 2.2,
    cameraSeconds: 1.3,
    attentionSeconds: 0.5,
    longestStillSeconds: 1.8,
    readingSeconds: 1,
  },
  length: { targetSeconds: 90, maximumSeconds: 120 },
  type: {
    family: 'Bricolage Grotesque Variable',
    captionPx: 62,
    captionWeight: 720,
    captionLineHeight: 1.12,
    captionLines: 2,
    labelPx: 48,
    labelWeight: 640,
    labelLineHeight: 1.15,
  },
  colour: { ink: '#0b1622', paper: '#f3ecdd', stress: '#f0a93b' },
  finish: { grain: 0.055, vignette: 0.34 },
  // Brings recordings to about -14 LUFS.
  narrationVolume: 0.78,
}
