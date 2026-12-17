import { DAYLIGHT, FLAT, InventedWorkspace } from './invented-workspace'
import { TOYS } from './toys'

/** A small chest rides on the lid of a large one, so that every way of placing things is in one shot. */
const STAGE = {
  begin: { 'chest.open': 'shut', 'chest.lift': 'down', 'small.open': 'shut', 'small.lift': 'down' },
  layer: {
    kind: 'stage',
    set: { fits: 'toys/level' },
    cast: {
      chest: { id: 'toys/chest' },
      small: { id: 'toys/chest', on: 'chest.handle', at: [0.1, 0, 0], turn: [0, 0, 30], size: 0.3 },
    },
    camera: { on: 'chest.whole', framing: 'near' },
    light: 'interior',
    lightFor: 'chest.whole',
    guide: 'lamp',
    creep: 'slow',
  },
}
const ACTIONS = [
  { verb: 'run', target: 'chest.open', to: 'wide', seconds: 0.5, curve: 'settle' },
  // It overshoots, so it goes past the end of the model's clip.
  { verb: 'run', target: 'chest.lift', to: 'up', seconds: 0.6, curve: 'snap' },
  { verb: 'camera', on: 'small.whole', framing: 'far', seconds: 0.6 },
  { verb: 'attend', target: 'chest.coin' },
]
/** What the film is called. */
export const TOYBOX = 'toybox'
const CHOSEN = {
  id: TOYBOX,
  profile: 'daylight',
  format: 'social/vertical',
  reviews: [],
  packs: ['toys'],
  seconds: 2,
}

/** The same film, and one word of it. */
export async function toyboxIn(renderer: string): Promise<InventedWorkspace> {
  const workspace = await InventedWorkspace.of([{ ...CHOSEN, stage: STAGE, actions: ACTIONS }])
  await workspace.plantExtension(FLAT)
  await workspace.plantProfile(DAYLIGHT)
  await workspace.plantPack('toys', { meanings: './meanings.json' }, TOYS)
  await workspace.rewrite('profiles/daylight/profile.json', (profile: object) => ({
    ...profile,
    packs: ['toys'],
    bindings: { 'toys/level': 'toys/board' },
  }))
  await workspace.rewrite(`projects/${TOYBOX}/project.json`, (choices: object) => ({
    ...choices,
    renderers: [renderer],
  }))
  return workspace
}
