import type { ResourceDefinition } from '@wonderframe/core'
import { type Model, modelFile, type Turn } from './model-file'

/*
 * Invented things that no code draws: a definition, and one model file each. A board to put things on, and a chest
 * whose lid opens, with a place on the lid where something can stand.
 */

/** A quarter of a turn, backwards about the hinge. */
const OPEN = [-Math.SQRT1_2 * 0.9, 0, 0, Math.sqrt(1 - 0.81 / 2)] as const
const SHUT = [0, 0, 0, 1] as const

const model = { licence: 'invented', tags: ['invented'] }

export const BOARD = {
  ...model,
  summary: 'A board',
  parts: { top: 'The board' },
  marks: { end: 'Its far right end' },
  surfaces: { timber: 'The board' },
  fits: ['toys/level'],
  forms: { model: './board.glb' },
} satisfies ResourceDefinition
export const BOARD_MODEL: Model = {
  nodes: [
    { name: 'top', box: { low: [-2, -1.5, -0.2], high: [2, 1.5, 0], role: 'timber' } },
    { name: 'end', at: [1.4, 0.8, 0] },
  ],
}

export const CHEST = {
  ...model,
  summary: 'A chest with a lid',
  parts: { whole: 'All of it', lid: 'The lid', body: 'What the lid is on', coin: 'What is in it' },
  marks: { handle: 'The middle of the lid' },
  controls: {
    open: { summary: 'Lifts the lid', positions: { shut: 0, ajar: 0.5, wide: 1 }, mix: 'exclusive' },
    'coin-up': { summary: 'Raises the coin', positions: { down: 0, up: 1 }, mix: 'add' },
  },
  surfaces: { structure: 'The chest', timber: 'The lid', accent: 'The coin' },
  forms: { model: './chest.glb' },
} satisfies ResourceDefinition
export const CHEST_MODEL: Model = {
  nodes: [
    { name: 'whole' },
    { name: 'body', parent: 'whole', box: { low: [-0.5, -0.4, 0], high: [0.5, 0.4, 0.6], role: 'structure' } },
    {
      name: 'lid',
      parent: 'whole',
      at: [0, 0.4, 0.6],
      box: { low: [-0.5, -0.8, 0], high: [0.5, 0, 0.1], role: 'timber' },
    },
    { name: 'handle', parent: 'lid', at: [0, -0.4, 0.1] },
    {
      name: 'coin',
      parent: 'whole',
      at: [0, 0, 0.5],
      box: { low: [-0.1, -0.1, -0.1], high: [0.1, 0.1, 0.1], role: 'accent' },
    },
    { name: 'change', parent: 'whole', at: [0.3, 0.2, 0.2], same: 'coin' },
  ],
  clips: {
    open: [{ node: 'lid', turns: [SHUT, OPEN] }],
    'coin-up': [
      {
        node: 'coin',
        slides: [
          [0, 0, 0.5],
          [0, 0, 1.3],
        ],
      },
    ],
  },
}

/** The same chest, as one look dresses it: its lid, and the mesh that two things share, are for `paint`, which no chest has. */
export const PAINTED_CHEST = {
  ...model,
  summary: 'A painted chest',
  from: 'toys/chest',
  surfaces: { accent: 'paint', timber: 'paint' },
} satisfies ResourceDefinition

/** A post that carries two things, one of them dressed. Nothing of it is drawn twice. */
const STALL = {
  ...model,
  summary: 'A stall',
  parts: { post: 'What carries the rest' },
  marks: { shelf: 'The top of the post', foot: 'Its bottom' },
  surfaces: { timber: 'The post' },
  contains: {
    chest: { id: 'toys/painted-chest', on: 'shelf', size: 0.5 },
    step: { id: 'toys/board', on: 'foot', at: [0, 0, 0.02], size: 0.1 },
  },
  forms: { model: './stall.glb' },
} satisfies ResourceDefinition
const STALL_MODEL: Model = {
  nodes: [
    { name: 'post', box: { low: [-0.3, -0.3, 0], high: [0.3, 0.3, 0.5], role: 'timber' } },
    { name: 'shelf', at: [0, 0, 0.5] },
    { name: 'foot', at: [0, -0.5, 0] },
  ],
}

const STEPS = 24
const aroundOnce = Array.from({ length: STEPS + 1 }, (_, step): Turn => {
  const half = (step / STEPS) * Math.PI
  return [0, 0, Math.sin(half), Math.cos(half)]
})

/** The furry ball and its table again, as plain shapes for renderers that cannot grow fur. */
const BALL_MODEL: Model = {
  nodes: [
    { name: 'whole', at: [0, 0, 0.5], box: { low: [-0.5, -0.5, -0.5], high: [0.5, 0.5, 0.5], role: 'structure' } },
    { name: 'top', parent: 'whole', at: [0, 0, 0.5] },
  ],
  clips: {
    spin: [{ node: 'whole', turns: aroundOnce }],
    hop: [
      {
        node: 'whole',
        slides: [
          [0, 0, 0.5],
          [0, 0, 0.9],
        ],
      },
    ],
  },
}
const TABLE_MODEL: Model = { nodes: [{ name: 'top', box: { low: [-2, -2, -0.2], high: [2, 2, 0], role: 'timber' } }] }

/** Model files that a film's own ball and table name, by where they go in its folder. */
export const FUZZY_MODELS = {
  'resources/ball/ball.glb': modelFile(BALL_MODEL),
  'resources/table/table.glb': modelFile(TABLE_MODEL),
}

/** What "toys/level" means. The board is, and nothing else here claims to be. */
export const TOYS_LEVEL = { height: 0, width: 3, depth: 2, within: 0.01, share: 0.9 }

/** A pack of both. There is no code in it at all. */
export const TOYS = {
  'resources/board/resource.json': BOARD,
  'resources/board/board.glb': modelFile(BOARD_MODEL),
  'resources/chest/resource.json': CHEST,
  'resources/chest/chest.glb': modelFile(CHEST_MODEL),
  'resources/painted-chest/resource.json': PAINTED_CHEST,
  'resources/stall/resource.json': STALL,
  'resources/stall/stall.glb': modelFile(STALL_MODEL),
  'meanings.json': { fits: { level: { summary: 'Somewhere level', level: TOYS_LEVEL } } },
}
