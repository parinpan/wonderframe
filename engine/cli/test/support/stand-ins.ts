import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import type {
  Compositor,
  FilmIngredients,
  Profile,
  Project,
  Renderer,
  ResourceDefinition,
  Survey,
} from '@wonderframe/core'
import { stagePlanOf } from '@wonderframe/standard'
import { hashOfBytes } from '../../src/film-lock'
import { InstalledLibrary } from '../../src/installed-library'

const STANDARD = resolve(import.meta.dirname, '../../../standard')
const standard = JSON.parse(await readFile(join(STANDARD, 'package.json'), 'utf8'))

/** A subject nobody has made a film about, so nothing here can lean on one that exists. */
const KETTLE = {
  summary: 'A kettle',
  tags: ['tea'],
  licence: 'invented',
  parts: { whole: 'All of it', lid: 'The lid' },
  controls: {
    lid: {
      summary: 'Lifts',
      positions: { on: 0, off: 1 },
      mix: 'exclusive',
      default: {
        start: 'on',
        seconds: 0.5,
        curve: 'settle',
        because: 'It is how lids are lifted.',
        approved: '2026-12-17',
      },
    },
  },
  surfaces: {},
  forms: { sketch: './kettle.txt' },
} satisfies ResourceDefinition
const KITCHEN = {
  summary: 'A kitchen',
  licence: 'invented',
  parts: {},
  surfaces: {},
  forms: { sketch: './kitchen.txt' },
} satisfies ResourceDefinition

export const FORMAT = {
  id: 'square',
  width: 1080,
  height: 1080,
  fps: 25,
  safeArea: { left: 50, top: 50, width: 980, height: 980 },
}

export const PROFILE = {
  id: 'test',
  version: '1.0.0',
  status: 'provisional',
  layers: {
    stage: { framings: { any: { around: 0, above: 10, focal: 50, fstop: 8, fill: 0.9 } } },
  },
  extensions: {},
  pacing: {
    leadSeconds: 0,
    tailSeconds: 0.5,
    anticipationSeconds: 0,
    labelSeconds: 1,
    cameraSeconds: 1,
    attentionSeconds: 0.2,
    readingSeconds: 1,
    maximumSeconds: 60,
  },
  speech: { secondsPerCharacter: 0.05, pauseSeconds: {}, volume: 1 },
  type: {
    family: 'Any',
    captions: {
      px: 40,
      weight: 400,
      lineHeight: 1,
      lines: 1,
      place: 'bottom',
      clearance: 0.5,
      longestPhrase: 40,
      shortestPhrase: 10,
    },
    labels: { px: 30, weight: 400, lineHeight: 1, letterWidth: 0.5, gapPx: 20, widthPx: 300 },
  },
  colour: { ink: '#000000', paper: '#ffffff', stress: '#ff0000' },
  standards: {
    longestStillSeconds: 60,
    mostHidden: 0.5,
    mostOutside: 0.5,
    smallestSubjectPx: 10,
    smallestGapPx: 5,
    mostCovering: 1,
  },
} satisfies Profile

/** Sees everything clearly and renders nothing. */
export function renderer(rendered: string[] = [], pencil = '2B'): Renderer {
  return {
    id: 'stand-in',
    draws: ['stage'],
    reads: ['sketch'],
    player: 'frames',
    start: ({ root }) => ({
      survey: async (drawing): Promise<Survey> => {
        const { id, cast, durationInFrames } = stagePlanOf(drawing)
        const every = Array.from({ length: durationInFrames }, (): [number, number, number, number] => [
          300, 300, 700, 700,
        ])
        const names = Object.keys(cast)
          .filter((alias) => alias !== 'stage')
          .flatMap((alias) => [`${alias}.whole`, `${alias}.lid`])
        return {
          shot: id,
          seconds: 0,
          parts: Object.fromEntries(names.map((name) => [name, every])),
          hidden: Object.fromEntries(names.map((name) => [name, [[0, 0]]])),
        }
      },
      draw: async (drawing, quality, frames) => {
        rendered.push(`${stagePlanOf(drawing).id} ${quality} ${frames.length}`)
        return { player: 'frames', files: {}, isKept: true, data: null }
      },
      madeFrom: async ({ assets }) => ({
        told: 'in pencil',
        files: Object.fromEntries(
          await Promise.all(
            Object.values(assets).map(({ resource: { folder, definition } }) =>
              hashed(root, join(folder, definition.forms.sketch ?? '')),
            ),
          ),
        ),
        tools: { pencil },
      }),
    }),
  }
}

async function hashed(root: string, file: string): Promise<[name: string, sha256: string]> {
  return [relative(root, file), hashOfBytes(await readFile(file))]
}

/** Keeps what it was given instead of making a film of it. */
export function compositor(received: FilmIngredients[] = []): Compositor {
  return {
    id: 'stand-in',
    plays: ['frames', 'still'],
    start: () => ({
      boardFrames: () => [0, 1],
      madeFrom: async () => ({ told: null, files: {}, tools: { scissors: '1.0.0' } }),
      prepare: async (ingredients) => {
        received.push(ingredients)
        const write = (file: string) => writeFile(file, 'a picture')
        return { video: write, still: write, storyboard: write }
      },
    }),
  }
}

const STAGE = {
  kind: 'stage',
  set: { id: 'tea/kitchen' },
  cast: { kettle: { id: 'tea/kettle' } },
  camera: { on: 'kettle.whole', framing: 'any' },
  light: 'none',
  lightFor: 'kettle.whole',
  guide: 'none',
  creep: 'none',
}
const PRODUCTION = {
  id: 'tea',
  shots: [
    {
      id: 'boil',
      layers: [STAGE],
      say: 'boil',
      beats: [
        {
          cue: 'lid',
          actions: [
            { verb: 'run', target: 'kettle.lid', to: 'off' },
            { verb: 'annotate', target: 'kettle.lid', words: 'lid', side: 'above' },
          ],
        },
      ],
    },
    {
      id: 'wait',
      layers: [STAGE],
      seconds: 2,
      beats: [],
    },
  ],
}

const FILES = {
  'production.json': JSON.stringify(PRODUCTION),
  'words/en.json': JSON.stringify({ boil: 'Lift the {lid}lid.', lid: 'The lid' }),
  'resources/kettle/resource.json': JSON.stringify(KETTLE),
  'resources/kettle/kettle.txt': 'a kettle',
  'resources/kitchen/resource.json': JSON.stringify(KITCHEN),
  'resources/kitchen/kitchen.txt': 'a kitchen',
}

/** Writes a complete project on an invented subject, and returns the choices it makes. */
export async function makeProject(root: string, choices: Partial<Project> = {}): Promise<Project> {
  const path = join(root, 'tea')
  for (const [name, text] of Object.entries(FILES)) {
    await mkdir(dirname(join(path, name)), { recursive: true })
    await writeFile(join(path, name), text)
  }
  return {
    id: 'tea',
    profile: PROFILE,
    profileFolder: root,
    format: FORMAT,
    language: 'en',
    renderers: [{ name: 'stand-in', part: renderer() }],
    compositor: compositor(),
    narrator: null,
    owners: [{ name: 'tea', folder: path }],
    packages: [],
    meanings: {},
    vocabulary: {},
    reviews: [],
    library: await InstalledLibrary.open([{ owner: null, folder: STANDARD, adds: standard.wonderframe }], 'stand-in'),
    players: {},
    notes: [],
    ...choices,
  }
}
