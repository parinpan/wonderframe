import { DAYLIGHT, FLAT, InventedWorkspace } from './invented-workspace'
import { type Model, modelFile } from './model-file'
import { BOARD, BOARD_MODEL, CHEST, CHEST_MODEL } from './toys'

/*
 * One profile with things, a place to put them and a way to behave, and two films that have nothing to do with each
 * other but that profile. Neither holds a copy of anything.
 */

const STONE_MODEL: Model = {
  nodes: [{ name: 'whole', box: { low: [-0.3, -0.3, 0], high: [0.3, 0.3, 0.4], role: 'structure' } }],
}
const STONE = {
  summary: 'A stone',
  licence: 'invented',
  parts: { whole: 'All of it' },
  surfaces: { structure: 'All of it' },
  forms: { model: './stone.glb' },
}
/** The same chest, as somebody might improve it later. Its names are as they were. */
export const BETTER_CHEST = modelFile({
  ...CHEST_MODEL,
  nodes: CHEST_MODEL.nodes.map((node) =>
    node.name === 'coin' && node.box ? { ...node, box: { ...node.box, high: [0.2, 0.2, 0.2] } } : node,
  ),
})
export const BETTER_STONE = modelFile({
  nodes: STONE_MODEL.nodes.map((node) => (node.box ? { ...node, box: { ...node.box, high: [0.4, 0.3, 0.5] } } : node)),
})
const { fits: _, ...board } = BOARD

/** Turns a control over, and back. */
const WAVE = `
  import { ControlSchema, defineVerb } from '@wonderframe/core'
  import { z } from 'zod'
  export default defineVerb({
    data: z.strictObject({ target: ControlSchema }),
    play: ({ target }, score) => score.control(target).layer((frame) => Math.sin(frame / 9) ** 2),
  })`

export const WORLD = 'profiles/daylight'
/** Who uses what: by film, the shot with the chest and the one with the stone. */
export const FILMS = { garden: ['treasure', 'rest'], kitchen: ['lunch', 'pantry'] } as const
export type SharedFilm = keyof typeof FILMS

const shown = { light: 'interior', guide: 'lamp', creep: 'slow', set: { id: 'daylight/board' } }
const stageOf = (name: string, thing: string, framing: string) => ({
  kind: 'stage',
  ...shown,
  cast: { [name]: { id: `daylight/${thing}` } },
  lightFor: `${name}.whole`,
  camera: { on: `${name}.whole`, framing },
})

const GARDEN = {
  id: 'garden',
  shots: [
    {
      id: 'treasure',
      say: 'treasure',
      seconds: 1.5,
      layers: [stageOf('box', 'chest', 'near')],
      begin: { 'box.open': 'ajar', 'box.coin-up': 'down' },
      beats: [{ cue: 'start', actions: [{ verb: 'daylight/wave', target: 'box.coin-up' }] }],
    },
    { id: 'rest', say: 'rest', seconds: 1, layers: [stageOf('seat', 'stone', 'far')], beats: [] },
  ],
}
const KITCHEN = {
  id: 'kitchen',
  shots: [
    { id: 'pantry', say: 'pantry', seconds: 1, layers: [stageOf('loaf', 'stone', 'near')], beats: [] },
    {
      id: 'lunch',
      say: 'lunch',
      seconds: 2,
      layers: [stageOf('hamper', 'chest', 'far')],
      begin: { 'hamper.open': 'shut', 'hamper.coin-up': 'down' },
      beats: [
        {
          cue: 'lid',
          actions: [
            { verb: 'run', target: 'hamper.open', to: 'wide', seconds: 0.4, curve: 'settle' },
            { verb: 'daylight/wave', target: 'hamper.coin-up' },
          ],
        },
      ],
    },
  ],
}
const WORDS = {
  garden: { treasure: 'Look what is in it.', rest: 'Sit.' },
  kitchen: { pantry: 'Bread.', lunch: 'Lift the {lid}lid.' },
}

function choicesOf(id: string, format: string, renderer: string): object {
  const tools = { renderers: [renderer], compositor: 'remotion', narrator: null, reviews: [], packs: [] }
  return { id, summary: 'Invented', keywords: [], profile: 'daylight', language: 'en', format, ...tools }
}

/** Both films, or only one, in a workspace with that profile. */
export async function sharedWorld(
  renderer: string,
  films: readonly SharedFilm[] = ['garden', 'kitchen'],
): Promise<InventedWorkspace> {
  const workspace = await InventedWorkspace.of([])
  await workspace.plantExtension(FLAT)
  await workspace.plantProfile(DAYLIGHT)
  await workspace.rewrite(`${WORLD}/package.json`, (manifest: object) => ({
    ...manifest,
    wonderframe: { verbs: { wave: './wave.ts' } },
  }))
  await workspace.plant(WORLD, {
    'wave.ts': WAVE,
    'resources/board/resource.json': board,
    'resources/board/board.glb': modelFile(BOARD_MODEL),
    'resources/chest/resource.json': CHEST,
    'resources/chest/chest.glb': modelFile(CHEST_MODEL),
    'resources/stone/resource.json': STONE,
    'resources/stone/stone.glb': modelFile(STONE_MODEL),
  })
  const told = {
    garden: { production: GARDEN, format: 'social/vertical' },
    kitchen: { production: KITCHEN, format: 'social/vertical' },
  }
  for (const id of films) {
    const { production, format } = told[id]
    await workspace.plant(`projects/${id}`, {
      'project.json': choicesOf(id, format, renderer),
      'production.json': production,
      'words/en.json': WORDS[id],
    })
  }
  return workspace
}
