import {
  type Action,
  Catalogue,
  fitProfile,
  type LayerKind,
  type Loaded,
  type MeasuredPlaces,
  ProductionCompiler,
  ProfileSchema,
  type Resource,
  ResourceSchema,
  type SceneSpeechData,
  type Verb,
} from '@wonderframe/core'
import { STAGE, stageLayer, stagesIn, wander } from '@wonderframe/standard'
import { expect, test } from 'vitest'
import { aliveWith, type Noise } from '../../behaviours/alive'
import blink from '../../behaviours/blink'
import delight from '../../behaviours/delight'
import notice from '../../behaviours/notice'
import watch from '../../behaviours/watch'
import told from '../../profile.json'
import pip from '../../resources/pip/resource.json'
import original from './original.json'

/*
 * `original.json` was read from the finished film's own code, which nothing here touches: every joint on every
 * frame, the noise it drew from Blender, and where the orrery's Moon was.
 */

const profile = ProfileSchema.parse(told)
const FPS = 30
const DEGREES = 0.00001

const format = {
  id: 'any',
  width: 1080,
  height: 1920,
  fps: FPS,
  safeArea: { left: 0, top: 0, width: 1080, height: 1920 },
}
const style = fitProfile(
  { ...profile, pacing: { ...profile.pacing, leadSeconds: 0, tailSeconds: 0, maximumSeconds: 60 } },
  format,
)

type Tracks = Readonly<Record<string, readonly number[]>>

/** What each of the original's joints became. */
const RENAMED: Readonly<Record<string, string>> = {
  'body-scale-x': 'body-breadth',
  'body-scale-y': 'body-depth',
  'body-scale-z': 'body-height',
  'mouth-scale-x': 'mouth-width',
  'mouth-scale-z': 'mouth-height',
  'smile-scale-x': 'smile-size',
  'smile-scale-z': 'smile-size',
  'lid-l-nod': 'lid-l-shut',
  'lid-r-nod': 'lid-r-shut',
  'brow-l-shift-z': 'brow-l-lift',
  'brow-r-shift-z': 'brow-r-lift',
}
const controlOf = (joint: string) => {
  const name = joint.toLowerCase().replace(/[._]/g, '-')
  return RENAMED[name] ?? name
}
/** The original left his mouth at full size when it was shut, and hid it. */
const expectedOf = (joint: string, value: number) => (joint.startsWith('mouth') && value === 1 ? 0 : value)

const PUPPET: Resource = {
  id: 'night-workshop/pip',
  folder: '/test/resources/pip',
  definition: ResourceSchema.parse(pip),
}
const MACHINE: Resource = {
  id: 'test/machine',
  folder: '/test/resources/machine',
  definition: {
    summary: 'Something to watch',
    licence: 'invented',
    parts: { whole: 'All of it' },
    surfaces: {},
    forms: { none: './none' },
  },
}

const recorded =
  (tracks: Tracks, first: number): Noise =>
  (frame, period, seed) =>
    tracks[`${period}/${seed}`]?.[frame - first] ?? Number.NaN

interface Scene {
  readonly frames: number
  /** When each word is heard. */
  readonly words: Readonly<Record<string, number>>
  readonly beats: readonly { readonly cue: string; readonly plusSeconds?: number; readonly actions: Action[] }[]
  readonly verbs: Readonly<Record<string, unknown>>
  readonly places?: MeasuredPlaces
}

function play({ frames, words, beats, verbs, places }: Scene): Tracks {
  const heard = Object.entries(words)
  const letters = heard.flatMap(([word, frame]) => [...`${word} `].map(() => frame / FPS))
  const spoken = heard.map(([word]) => `${word} `).join('')
  const speech: SceneSpeechData = {
    text: spoken.trim(),
    requestHash: 'test',
    audioFile: null,
    durationSeconds: 0,
    characterStartSeconds: letters.slice(0, -1),
    characterEndSeconds: letters.slice(0, -1),
  }
  const stage = {
    kind: 'stage',
    set: { id: MACHINE.id },
    cast: { pip: { id: PUPPET.id, options: { coat: 'light' } }, machine: { id: MACHINE.id } },
    camera: { on: 'pip.whole', framing: 'wide' },
    light: 'none',
    lightFor: 'pip.whole',
    guide: 'none',
    creep: 'none',
  }
  const film = {
    id: 'trial',
    shots: [
      {
        id: 'one',
        say: 'line',
        seconds: frames / FPS,
        layers: [stage],
        beats: beats.map((beat) => ({ plusSeconds: 0, ...beat })),
      },
    ],
  }
  const loaded: Loaded = {
    verbs: new Map(Object.entries(verbs) as [string, Verb][]),
    phrases: new Map(),
    curves: new Map(),
    layers: new Map([[STAGE, stageLayer as LayerKind]]),
  }
  const line = heard.map(([word]) => `{${word}}${word}`).join(' ')
  const cut = new ProductionCompiler(new Catalogue([PUPPET, MACHINE]), style, loaded).compile(
    film,
    { line },
    { speech: { line: speech }, ...(places && { places: { one: places } }) },
  )
  expect(cut.durationInFrames).toBe(frames)
  return cut.shots.flatMap(stagesIn)[0]?.controls.pip ?? {}
}

/** The joint and frame that is farthest from the original, and by how much. */
function farthest(joints: Tracks, played: Tracks): { joint: string; by: number } {
  const all = Object.entries(joints).map(([joint, expected]) => {
    const track = played[controlOf(joint)] ?? []
    const off = expected.map((value, index) =>
      Math.abs(expectedOf(joint, value) - (track[index] ?? Number.POSITIVE_INFINITY)),
    )
    return { joint, by: track.length === expected.length ? Math.max(...off) : Number.POSITIVE_INFINITY }
  })
  return all.reduce((worst, each) => (each.by > worst.by ? each : worst))
}

const { notice: struck, bench } = original
const noticing = (noise: Noise): Scene => ({
  frames: struck.frames,
  words: { up: struck.lookAt, moon: struck.struckAt },
  beats: [
    { cue: 'start', actions: [{ verb: 'alive', who: 'pip', wind: 0.8, seed: 0 }] },
    { cue: 'up', actions: [{ verb: 'notice', who: 'pip', struckOn: 'moon' }] },
  ],
  verbs: { alive: aliveWith(noise), notice },
})

test('noticing something, which waits for two words, is the original on every joint and frame', () => {
  const played = play(noticing(recorded(struck.noise, struck.noiseFirst)))
  expect(farthest(struck.joints, played).by).toBeLessThan(DEGREES)
})

/** A place as he sees it, from where the film put him. */
function seenByHim([x, y, z]: readonly number[]): [number, number, number] {
  const [besideX = 0, besideY = 0] = [(x ?? 0) - (bench.stands[0] ?? 0), (y ?? 0) - (bench.stands[1] ?? 0)]
  const turn = (-bench.facing * Math.PI) / 180
  return [
    besideX * Math.cos(turn) - besideY * Math.sin(turn),
    besideX * Math.sin(turn) + besideY * Math.cos(turn),
    z ?? 0,
  ]
}

test('watching something turn, with every layer on top of every other, is too', () => {
  const blinking = { verb: 'blink', who: 'pip' }
  const played = play({
    frames: bench.frames,
    words: bench.cues,
    beats: [
      {
        cue: 'start',
        actions: [
          { verb: 'alive', who: 'pip', wind: 0.25, seed: 7 },
          { verb: 'watch', who: 'pip', on: 'machine.whole', nod: 9 },
          { ...blinking, beforeEndSeconds: 14 / FPS },
        ],
      },
      { cue: 'start', plusSeconds: 22 / FPS, actions: [blinking] },
      { cue: 'turns', plusSeconds: (34 - 12) / FPS, actions: [blinking] },
      { cue: 'about', plusSeconds: 4 / FPS, actions: [blinking] },
      { cue: 'days', actions: [{ verb: 'delight', who: 'pip' }] },
      { cue: 'days', plusSeconds: 2 / FPS, actions: [blinking] },
    ],
    verbs: { alive: aliveWith(recorded(bench.noise, bench.noiseFirst)), watch, blink, delight },
    places: { firstKey: bench.moonFirst, tracks: { 'machine.whole from pip': bench.moon.map(seenByHim) } },
  })
  expect(farthest(bench.joints, played).by).toBeLessThan(DEGREES)
})

/* Blender's noise over 20,000 frames, for four periods and seeds: how far it strays, and how far it goes in a period. */
const BLENDER = { strays: [0.45, 0.61], goes: [1.15, 1.19] } as const

test("the engine's own noise sways about as far and as fast as the original's, though never the same", () => {
  const period = 55
  const ours = Array.from({ length: 20_000 }, (_, frame) => wander(frame, period, 3))
  const strays = Math.sqrt(ours.reduce((sum, value) => sum + value ** 2, 0) / ours.length)
  const goes =
    (ours.slice(1).reduce((sum, value, index) => sum + Math.abs(value - (ours[index] ?? 0)), 0) / ours.length) * period
  expect(strays).toBeGreaterThan(BLENDER.strays[0] * 0.9)
  expect(strays).toBeLessThan(BLENDER.strays[1])
  expect(goes).toBeGreaterThan(BLENDER.goes[0] * 0.9)
  expect(goes).toBeLessThan(BLENDER.goes[1] * 1.1)
  expect(play(noticing(wander))['head-tilt']).not.toEqual(struck.joints['head.tilt'])
})
