import {
  Catalogue,
  type Cut,
  type CutShot,
  type Format,
  fitProfile,
  type Production,
  ProductionCompiler,
  type Profile,
  type Resource,
  type Words,
} from '@wonderframe/core'
import { type StagePlan, stagesIn } from '../../src'
import { standard } from './standard'
import { annotate, at, attend, run } from './verbs'

/* An invented film about a gate, for every test of the compiler. */

export const gate = {
  id: 'library/gate',
  folder: '/library/resources/gate',
  definition: {
    summary: 'A gate',
    licence: 'invented',
    parts: { whole: 'All of it', bolt: 'The bolt' },
    marks: { post: 'The top of its post' },
    controls: {
      slide: {
        summary: 'Slides',
        positions: { shut: 0, open: 1 },
        mix: 'exclusive',
        default: {
          start: 'shut',
          seconds: 1,
          curve: 'settle',
          because: 'It is how most gates slide.',
          approved: '2026-12-17',
        },
      },
    },
    options: {
      size: {
        values: ['small', 'large'],
        default: { value: 'small', because: 'Most gates are small.', approved: '2026-12-17' },
      },
    },
    reveals: { bolt: { cutaway: { control: 'slide', to: 'open' } } },
    surfaces: {},
    forms: { any: './gate.any' },
  },
} satisfies Resource
export const room = {
  id: 'library/room',
  folder: '/library/resources/room',
  definition: {
    summary: 'A room',
    licence: 'invented',
    parts: { floor: 'The floor' },
    surfaces: {},
    forms: { any: './room.any' },
  },
} satisfies Resource
export const catalogue = new Catalogue([gate, room])

export const format: Format = {
  id: 'tall',
  width: 1080,
  height: 1920,
  fps: 30,
  safeArea: { left: 120, top: 288, width: 768, height: 960 },
}

export const profile = {
  id: 'test',
  version: '1.0.0',
  status: 'provisional',
  layers: {
    stage: {
      framings: {
        wide: { around: 0, above: 10, focal: 50, fstop: 8, fill: 0.9 },
        near: { around: 5, above: 10, focal: 85, fstop: 4, fill: 0.9 },
      },
      creeps: { slow: 0.04 },
    },
  },
  extensions: {},
  pacing: {
    leadSeconds: 0.2,
    tailSeconds: 0.5,
    anticipationSeconds: 0.1,
    labelSeconds: 1,
    cameraSeconds: 1,
    attentionSeconds: 0.5,
    readingSeconds: 1,
    maximumSeconds: 20,
  },
  speech: { secondsPerCharacter: 0.1, pauseSeconds: { '.': 0.5 }, volume: 1 },
  type: {
    family: 'Any',
    captions: {
      px: 60,
      weight: 700,
      lineHeight: 1.1,
      lines: 2,
      place: 'top',
      clearance: 0.6,
      longestPhrase: 48,
      shortestPhrase: 14,
    },
    labels: { px: 48, weight: 600, lineHeight: 1.15, letterWidth: 0.5, gapPx: 34, widthPx: 400 },
  },
  colour: { ink: '#000000', paper: '#ffffff', stress: '#ff0000' },
  standards: {
    longestStillSeconds: 2,
    mostHidden: 0.4,
    mostOutside: 0.15,
    smallestSubjectPx: 90,
    smallestGapPx: 14,
    mostCovering: 0.1,
  },
} satisfies Profile
export const style = fitProfile(profile, format)

export const words: Words = { line: 'Now the {slides}bolt slides away.', tag: 'The bolt' }
export const SPOKEN = 'Now the bolt slides away.'

export function speech(text = SPOKEN, secondsPerLetter = 0.1) {
  const starts = Array.from(text, (_, index) => index * secondsPerLetter)
  return {
    line: {
      text,
      requestHash: 'x',
      audioFile: null,
      durationSeconds: text.length * secondsPerLetter,
      characterStartSeconds: starts,
      characterEndSeconds: starts.map((start) => start + secondsPerLetter),
    },
  }
}

type Shot = Production['shots'][number]
/** Changes to the shot, or to the stage that is its only layer. */
export type ShotChange = Partial<Shot> & { readonly set?: object; readonly cast?: object; readonly camera?: object } & {
  readonly light?: string
}

const GATE = { gate: { id: 'library/gate' } }

export function gateFilm({ set, cast = GATE, camera, light = 'none', ...change }: ShotChange = {}): Production {
  const [lead] = Object.keys(cast)
  const stage = {
    kind: 'stage',
    set: set ?? { id: 'library/room' },
    cast,
    camera: camera ?? { on: 'gate.whole', framing: 'wide' },
    light,
    lightFor: `${lead}.whole`,
    guide: 'none',
    creep: 'none',
  }
  const beats = [
    at(
      'slides',
      run('gate.slide', { to: 'open' }),
      attend('gate.bolt'),
      annotate('gate.bolt', 'tag', { side: 'below' }),
    ),
  ]
  return { id: 'film', shots: [{ id: 'one', layers: [stage], say: 'line', beats, ...change }] }
}

export const compile = (film: Production, spoken = speech()): Cut =>
  new ProductionCompiler(catalogue, style, standard).compile(film, words, { speech: spoken })
export const only = (cut: Cut) => {
  const [shot] = cut.shots
  if (!shot) throw new Error('no shot')
  return shot
}
export const stageOf = (shot: CutShot): StagePlan => {
  const [stage] = stagesIn(shot)
  if (!stage) throw new Error('no stage')
  return stage
}

export const slideOf = (shot: CutShot) => stageOf(shot).controls.gate?.slide ?? []
/** The last frame before the gate begins to slide. */
export const movesFrom = (shot: CutShot) => slideOf(shot).lastIndexOf(0) + stageOf(shot).firstKey
