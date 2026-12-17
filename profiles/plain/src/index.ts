import { resolve } from 'node:path'
import type { Profile } from '@wonderframe/core'

const HERE = resolve(import.meta.dirname, '..')

/** The least a profile can say. Copy it to start a new one, or switch to it to see a film without its style. */
const plain: Profile = {
  id: 'plain',
  version: '0.1.0',
  status: 'provisional',
  looks: {
    'renderer-blender': { path: resolve(HERE, 'blender'), package: 'plain_look' },
    'compositor-remotion': { skin: resolve(HERE, 'remotion/skin.tsx') },
  },
  framings: ['wide', 'hero', 'explain', 'detail'],
  pacing: {
    leadSeconds: 0.3,
    tailSeconds: 0.5,
    anticipationSeconds: 0.1,
    labelSeconds: 2,
    cameraSeconds: 1,
    attentionSeconds: 0.4,
    readingSeconds: 1,
    maximumSeconds: 600,
  },
  speech: { secondsPerCharacter: 0.065, pauseSeconds: { '.': 0.3, '?': 0.3, '!': 0.3, ',': 0.15 }, volume: 1 },
  type: {
    family: 'Helvetica Neue',
    captions: {
      px: 52,
      weight: 600,
      lineHeight: 1.2,
      lines: 2,
      place: 'bottom',
      clearance: 0.6,
      longestPhrase: 56,
      shortestPhrase: 12,
    },
    labels: { px: 40, weight: 500, lineHeight: 1.2, letterWidth: 0.55, gapPx: 48, widthPx: 400 },
    titles: { px: 88, weight: 600, lineHeight: 1.15, letterWidth: 0.55, widthPx: 860 },
  },
  colour: { ink: '#1b1b1b', paper: '#f7f7f5', stress: '#9fd0ff' },
  standards: {
    longestStillSeconds: 2.5,
    mostHidden: 0.4,
    mostOutside: 0.15,
    smallestSubjectPx: 80,
    smallestGapPx: 12,
    mostCovering: 0.1,
  },
}

export default plain
