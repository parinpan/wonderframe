import { DAYLIGHT, FLAT, InventedWorkspace } from './invented-workspace'
import { TOYS } from './toys'

/**
 * A small chest rides on the lid of a large one, and another, dressed, comes with the stall that contains it, so that
 * every way of putting things together is in one shot.
 */
const STAGE = {
  begin: Object.fromEntries(
    ['chest', 'small', 'stall.chest'].flatMap((path) => [
      [`${path}.open`, 'shut'],
      [`${path}.coin-up`, 'down'],
    ]),
  ),
  layer: {
    kind: 'stage',
    set: { fits: 'toys/level' },
    cast: {
      chest: { id: 'toys/chest' },
      small: { id: 'toys/chest', on: 'chest.handle', at: [0.1, 0, 0], turn: [0, 0, 30], size: 0.3 },
      stall: { id: 'toys/stall', at: [-1.2, 0.6, 0] },
    },
    camera: { on: 'chest.whole', framing: 'near' },
    light: 'interior',
    lightFor: 'chest.whole',
    guide: 'lamp',
    creep: 'slow',
  },
}
const ACTIONS = [
  { verb: 'run', target: 'stall.chest.coin-up', to: 'up', seconds: 0.6, curve: 'settle' },
  { verb: 'run', target: 'chest.open', to: 'wide', seconds: 0.5, curve: 'settle' },
  // It overshoots, so it goes past the end of the model's clip.
  { verb: 'run', target: 'chest.coin-up', to: 'up', seconds: 0.6, curve: 'snap' },
  { verb: 'camera', on: 'small.whole', framing: 'far', seconds: 0.6 },
  { verb: 'attend', target: 'chest.coin' },
]
interface Surfaced {
  readonly surfaces: object
}
interface Dressing {
  readonly extensions: Readonly<Record<'renderer-blender' | 'renderer-flat', Surfaced>>
}
const painted = (told: Surfaced, paint: unknown) => ({ ...told, surfaces: { ...told.surfaces, paint } })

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
  await workspace.rewrite('profiles/daylight/profile.json', ({ extensions, ...profile }: Dressing) => ({
    ...profile,
    packs: ['toys'],
    bindings: { 'toys/level': 'toys/board' },
    extensions: {
      ...extensions,
      'renderer-blender': painted(extensions['renderer-blender'], { recipe: 'matt', tone: 0.9 }),
      'renderer-flat': painted(extensions['renderer-flat'], [1, 1, 0.2]),
    },
  }))
  await workspace.rewrite(`projects/${TOYBOX}/project.json`, (choices: object) => ({
    ...choices,
    renderers: [renderer],
  }))
  return workspace
}
