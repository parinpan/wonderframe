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
  type SceneSpeechData,
  type Verb,
} from '@wonderframe/core'
import { STAGE, stageLayer, stagesIn, wander } from '@wonderframe/standard'
import { expect, test } from 'vitest'
import told from '../../profile.json'
import original from './original.json'
import { blinks, delight, type Noise, noticeWith, watchWith } from './performances'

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
const controlOf = (joint: string) => joint.toLowerCase().replace(/[._]/g, '-')

const puppet = (joints: Tracks): Resource => ({
  id: 'test/puppet',
  folder: '/test/resources/puppet',
  definition: {
    summary: 'Only its joints',
    licence: 'invented',
    parts: { whole: 'All of it', moon: 'Something to watch' },
    controls: Object.fromEntries(
      Object.keys(joints).map((joint) => {
        const isSize = joint.includes('scale')
        const mix = isSize ? ('multiply' as const) : ('add' as const)
        const start = { start: 'rest', because: 'Nothing moves it yet.', approved: '2026-12-17' }
        return [controlOf(joint), { summary: '', positions: { rest: isSize ? 1 : 0 }, mix, default: start }]
      }),
    ),
    surfaces: {},
    forms: { none: './none' },
  },
})

const recorded =
  (tracks: Tracks, first: number): Noise =>
  (frame, period, seed) =>
    tracks[`${period}/${seed}`]?.[frame - first] ?? Number.NaN

interface Scene {
  readonly joints: Tracks
  readonly frames: number
  /** When each word is heard. */
  readonly words: Readonly<Record<string, number>>
  readonly beats: readonly { readonly cue: string; readonly plusSeconds?: number; readonly actions: Action[] }[]
  readonly verbs: Readonly<Record<string, unknown>>
  readonly places?: MeasuredPlaces
}

function play({ joints, frames, words, beats, verbs, places }: Scene): Tracks {
  const resource = puppet(joints)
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
    set: { id: 'test/puppet' },
    cast: { pip: { id: 'test/puppet' }, orrery: { id: 'test/puppet' } },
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
  const cut = new ProductionCompiler(new Catalogue([resource]), style, loaded).compile(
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
    const off = expected.map((value, index) => Math.abs(value - (track[index] ?? Number.POSITIVE_INFINITY)))
    return { joint, by: track.length === expected.length ? Math.max(...off) : Number.POSITIVE_INFINITY }
  })
  return all.reduce((worst, each) => (each.by > worst.by ? each : worst))
}

const { notice, bench } = original
const noticing = (noise: Noise): Scene => ({
  joints: notice.joints,
  frames: notice.frames,
  words: { up: notice.lookAt, moon: notice.struckAt },
  beats: [{ cue: 'up', actions: [{ verb: 'notice', who: 'pip', struckOn: 'moon' }] }],
  verbs: { notice: noticeWith(noise) },
})

test('noticing something, which waits for two words, is the original on every joint and frame', () => {
  const played = play(noticing(recorded(notice.noise, notice.noiseFirst)))
  expect(farthest(notice.joints, played).by).toBeLessThan(DEGREES)
})

test('watching the orrery turn, with every layer on top of every other, is too', () => {
  const { cues, stands, facing } = bench
  const watch = { verb: 'watch', who: 'pip', on: 'orrery.moon', stands, facing, nod: 9 }
  const blink = { verb: 'blink', who: 'pip' }
  const played = play({
    joints: bench.joints,
    frames: bench.frames,
    words: cues,
    beats: [
      { cue: 'start', actions: [watch, { ...blink, beforeEnd: 14 }] },
      { cue: 'start', plusSeconds: 22 / FPS, actions: [blink] },
      { cue: 'turns', plusSeconds: (34 - 12) / FPS, actions: [blink] },
      { cue: 'about', plusSeconds: 4 / FPS, actions: [blink] },
      { cue: 'days', actions: [{ verb: 'delight', who: 'pip' }] },
      { cue: 'days', plusSeconds: 2 / FPS, actions: [blink] },
    ],
    verbs: { watch: watchWith(recorded(bench.noise, bench.noiseFirst)), blink: blinks, delight },
    places: { firstKey: bench.moonFirst, tracks: { 'orrery.moon': bench.moon as [number, number, number][] } },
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
  expect(play(noticing(wander))['head-tilt']).not.toEqual(notice.joints['head.tilt'])
})
