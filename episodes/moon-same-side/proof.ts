import type { FilmDefinition } from '@wonderframe/film/cut'

/** Look-development proof: the hook and the key explanation, not the whole episode. */
export const proof: FilmDefinition = {
  id: 'proof',
  episodeId: 'moon-same-side',
  shots: [
    {
      id: 'wonder',
      blender: 'look_up.wonder',
      durationInFrames: 64,
      voice: { sceneId: 'hook', startFrame: 8 },
      cues: { up: 'up', moon: 'Moon' },
      emphasis: ['Moon'],
    },
    {
      id: 'vista',
      blender: 'look_up.vista',
      durationInFrames: 114,
      cues: { face: 'face' },
      emphasis: ['face'],
      note: { text: 'Moon not to scale.', edge: 'bottom' },
    },
    {
      id: 'bench',
      blender: 'explain.bench',
      durationInFrames: 206,
      voice: { sceneId: 'locked', startFrame: 8 },
      cues: { turns: 'turns', orbit: 'orbit', about: 'about', days: 'days' },
      emphasis: ['once'],
      note: { text: 'Sizes to scale.\nDistance shortened.', edge: 'under-caption' },
    },
  ],
}
