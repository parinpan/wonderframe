import { resolve } from 'node:path'
import type { Profile } from '@wonderframe/core'

const HERE = resolve(import.meta.dirname, '..')

/** The Night Workshop: a puppet film shot by lamplight. See docs/art-direction.md. */
const nightWorkshop: Profile = {
  id: 'night-workshop',
  version: '1.1.0',
  status: 'provisional',
  looks: {
    'renderer-blender': { path: resolve(HERE, 'blender'), package: 'night_workshop' },
    'compositor-remotion': { skin: resolve(HERE, 'remotion/skin.tsx') },
  },
  framings: ['wide', 'hero', 'explain', 'detail'],
  pacing: {
    leadSeconds: 0.25,
    tailSeconds: 0.55,
    anticipationSeconds: 0.15,
    labelSeconds: 2.2,
    cameraSeconds: 1.3,
    attentionSeconds: 0.5,
    readingSeconds: 1,
    maximumSeconds: 120,
  },
  speech: {
    // Leans slightly long, so a film rarely grows once its voice is recorded.
    secondsPerCharacter: 0.07,
    pauseSeconds: { '.': 0.4, '?': 0.4, '!': 0.4, ',': 0.18, ':': 0.25 },
    // Brings recordings to about -14 LUFS.
    volume: 0.78,
  },
  type: {
    family: 'Bricolage Grotesque Variable',
    captions: {
      px: 62,
      weight: 720,
      lineHeight: 1.12,
      lines: 2,
      place: 'top',
      clearance: 0.6,
      longestPhrase: 48,
      shortestPhrase: 14,
    },
    labels: { px: 48, weight: 640, lineHeight: 1.15, letterWidth: 0.5, gapPx: 34, widthPx: 400 },
  },
  colour: { ink: '#0b1622', paper: '#f3ecdd', stress: '#f0a93b' },
  standards: {
    longestStillSeconds: 1.8,
    mostHidden: 0.4,
    mostOutside: 0.15,
    smallestSubjectPx: 90,
    smallestGapPx: 14,
    mostCovering: 0.1,
  },
}

export default nightWorkshop
