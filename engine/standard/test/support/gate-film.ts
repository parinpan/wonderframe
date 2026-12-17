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
import { standard } from './standard'
import { annotate, at, attend, run } from './verbs'

/* An invented film about a gate, for every test of the compiler. */

export const gate: Resource = {
  id: 'instrument.gate',
  kind: 'instrument',
  mood: '',
  version: '1.0.0',
  status: 'provisional',
  summary: 'A gate',
  tags: ['test'],
  module: 'library.instrument.gate',
  anchors: { whole: 'All of it', bolt: 'The bolt' },
  drivers: {
    slide: {
      summary: 'Slides',
      positions: { shut: 0, open: 1 },
      start: 'shut',
      seconds: 1,
      ease: 'settle',
      mix: 'exclusive',
      declare: '',
    },
  },
  options: { size: ['small', 'large'] },
  reveals: { bolt: { cutaway: ['slide', 'open'] } },
  slots: {},
  data: [],
  sources: [],
}
export const room: Resource = {
  ...gate,
  id: 'set.room',
  kind: 'set',
  anchors: { floor: 'The floor' },
  drivers: {},
  options: {},
  reveals: {},
}
export const catalogue = new Catalogue([gate, room])

export const format: Format = {
  id: 'tall',
  width: 1080,
  height: 1920,
  fps: 30,
  safeArea: { left: 120, top: 288, width: 768, height: 960 },
}

export const profile: Profile = {
  id: 'test',
  version: '1.0.0',
  status: 'provisional',
  looks: {},
  framings: ['wide', 'near'],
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
}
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

export function gateFilm(change: Partial<Production['shots'][number]> = {}): Production {
  return {
    id: 'film',
    shots: [
      {
        id: 'one',
        set: { id: 'set.room' },
        cast: { gate: { id: 'instrument.gate' } },
        say: 'line',
        camera: { on: 'gate.whole', framing: 'wide' },
        beats: [
          at(
            'slides',
            run('gate.slide', { to: 'open' }),
            attend('gate.bolt'),
            annotate('gate.bolt', 'tag', { side: 'below' }),
          ),
        ],
        ...change,
      },
    ],
  }
}

export const compile = (film: Production, spoken = speech()): Cut =>
  new ProductionCompiler(catalogue, style, standard).compile(film, words, { speech: spoken })
export const only = (cut: Cut) => {
  const [shot] = cut.shots
  if (!shot) throw new Error('no shot')
  return shot
}

export const slideOf = ({ scene }: CutShot) => scene.controls.gate?.slide ?? []
/** The last frame before the gate begins to slide. */
export const movesFrom = (shot: CutShot) => slideOf(shot).lastIndexOf(0) + shot.scene.firstKey
