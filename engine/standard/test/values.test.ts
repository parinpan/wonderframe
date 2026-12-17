import { Catalogue, layOutLabels, ProductionCompiler, type Sight } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { cruise, settle, snap } from '../src'
import { compile, gate, gateFilm, only, room, stageOf, style, words } from './support/gate-film'
import { standard } from './support/standard'
import { at, moveCamera, run } from './support/verbs'

/*
 * Values that Blender's Python worked out before the engine did, so that no movement in a film changes by accident.
 * If one of these must change, every film made so far looks different.
 */

const CURVES = { cruise, settle, snap }
const SHARES = [0.1, 0.2, 0.3, 0.5, 0.8, 1, 1.2, 1.5]
const ON_CURVES = {
  settle: [0.00856, 0.05792, 0.16308, 0.5, 0.94208, 1, 1, 1],
  cruise: [0.026666666667, 0.106666666667, 0.233333333333, 0.5, 0.893333333333, 1, 1, 1],
  snap: [
    0.237613802955, 0.540759303282, 0.807739762504, 1.092795558032, 1.078444353992, 1.014266771392, 0.987033078903,
    0.992143931573,
  ],
}
/** Frame by frame: rests at 0.4, snaps to 1 from frame 27, and on to 0.25 from frame 75. */
const THERE_AND_BACK = [
  [0, 0.4],
  [27, 0.4],
  [30, 0.542568281773],
  [42, 1.055677334819],
  [57, 1.008560062835],
  [75, 0.997698441962],
  [80, 0.670305774826],
  [90, 0.181163380475],
  [104, 0.232802211354],
] as const

const expectClose = (found: readonly (number | undefined)[], wanted: readonly number[]) =>
  wanted.forEach((value, index) => {
    expect(found[index]).toBeCloseTo(value, 10)
  })

describe('movement is what it always was', () => {
  test.each(Object.keys(CURVES) as (keyof typeof CURVES)[])('along %s', (name) => {
    expectClose(SHARES.map(CURVES[name]), ON_CURVES[name])
  })

  test('for a control that starts part-way, moves and comes back', () => {
    const { slide } = gate.definition.controls
    const quick = {
      ...slide,
      default: { ...slide.default, curve: 'snap' },
      positions: { shut: 0.25, ajar: 0.4, open: 1 },
    }
    const ajar = { ...gate, definition: { ...gate.definition, controls: { slide: quick } } }
    const film = gateFilm({
      say: undefined,
      seconds: 4,
      begin: { 'gate.slide': 'ajar' },
      beats: [
        at({ cue: 'start', plusSeconds: 1 }, run('gate.slide', { to: 'open' })),
        at({ cue: 'start', plusSeconds: 2.6 }, run('gate.slide', { to: 'shut' })),
      ],
    })
    const scene = stageOf(
      only(new ProductionCompiler(new Catalogue([ajar, room]), style, standard).compile(film, words, { speech: {} })),
    )
    const values = scene.controls.gate?.slide ?? []
    expectClose(
      THERE_AND_BACK.map(([frame]) => values[frame - scene.firstKey]),
      THERE_AND_BACK.map(([, value]) => value),
    )
  })

  test('for the camera and the eye, which open where they should be and settle into each move', () => {
    const scene = stageOf(
      only(compile(gateFilm({ beats: [at({ cue: 'start', plusSeconds: 1 }, moveCamera('gate.bolt', 'near'))] }))),
    )
    for (const [opening, move] of [scene.camera, scene.attention]) {
      expect(new Set(opening?.progress)).toEqual(new Set([1]))
      const { frame: start = 0, length = 0 } = move ?? {}
      expect([start, length]).toEqual([27, 30])
      expectClose(
        [0.1, 0.5, 1].map((share) => move?.progress[start + share * length - scene.firstKey]),
        [0.00856, 0.5, 1],
      )
    }
  })

  test('for the shot itself, which passes evenly', () => {
    const { elapsed, durationInFrames, firstKey } = stageOf(only(compile(gateFilm())))
    expect(elapsed[9 - firstKey]).toBeCloseTo(10 / (durationInFrames + 2), 10)
  })
})

test('a label knows where its subject is on each of its own frames', () => {
  const shot = only(compile(gateFilm()))
  const track = Array.from({ length: shot.durationInFrames }, (_, frame): [number, number, number, number] => [
    frame,
    700,
    600,
    1000,
  ])
  const survey: Sight = { parts: { 'gate.bolt': track }, hidden: {} }
  const [box] = layOutLabels(shot, survey, style)
  const { startFrame = 0, endFrame = 0 } = box?.label ?? {}
  expect(box?.subject[0]?.[0]).toBe(startFrame)
  expect(box?.subject.at(-1)?.[0]).toBe(endFrame - 1)
})
