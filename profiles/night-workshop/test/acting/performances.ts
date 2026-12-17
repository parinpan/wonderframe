import { defineVerb, PartSchema, type Place, type Score, type ValueAt, WordsKeySchema } from '@wonderframe/core'
import { snapWith } from '@wonderframe/standard'
import { z } from 'zod'

/*
 * A trial: Pip's two hardest performances, written as verbs, to learn whether the engine's contract can hold them.
 * The film they come from keeps its own. When Pip moves into this profile, these become its behaviours.
 */

/** Drifts between -1 and 1. The original's came from Blender, the engine has `wander`. */
export type Noise = (frame: number, period: number, seed: number) => number

/** What each joint's control is given on a frame. */
type Pose = Readonly<Record<string, ValueAt>>

const BREATH_FRAMES = 78
const SCARF = [1, 2, 3]

/** Never quite still: breath, sway and wind. */
function alive(noise: Noise, wind: number, seed: number): Pose {
  const breath = (frame: number) => Math.sin((frame * 2 * Math.PI) / BREATH_FRAMES)
  const scarf = SCARF.flatMap((link): [string, ValueAt][] => [
    [`scarf${link}-tilt`, (frame) => wind * 5 * noise(frame - 5 * link, 22, seed + 8)],
    [`scarf${link}-nod`, (frame) => wind * (2.5 + 3 * noise(frame - 5 * link, 26, seed + 9))],
  ])
  return {
    'body-tilt': (frame) => 0.7 * noise(frame, 70, seed),
    'body-scale-x': (frame) => 1 + 0.006 * breath(frame),
    'body-scale-y': (frame) => 1 + 0.008 * breath(frame),
    'body-scale-z': (frame) => 1 + 0.01 * breath(frame),
    'head-tilt': (frame) => 0.9 * noise(frame, 55, seed + 3),
    'head-look': (frame) => 0.9 * noise(frame, 80, seed + 5),
    'head-nod': (frame) => 0.5 * breath(frame),
    'arm-l-tilt': (frame) => -2 - 1.2 * breath(frame),
    'arm-r-tilt': (frame) => 2 + 1.2 * breath(frame),
    ...Object.fromEntries(scarf),
  }
}

const DOWN = {
  'head-nod': -7,
  'head-tilt': -3,
  'head-look': -9,
  'lid-l-nod': 0.22,
  'lid-r-nod': 0.22,
  'brow-l-shift-z': -0.004,
  'brow-r-shift-z': -0.004,
}
const AWE = {
  'head-nod': 15,
  'head-tilt': 4,
  'head-look': 4,
  'body-nod': 3,
  'brow-l-shift-z': 0.013,
  'brow-l-tilt': -8,
  'brow-r-shift-z': 0.013,
  'brow-r-tilt': 8,
  'arm-l-tilt': -7,
  'arm-r-tilt': 7,
  'scarf1-nod': 3,
  'scarf2-nod': 3,
}
const DELIGHT = { 'head-nod': 6, 'head-tilt': 8, 'brow-l-shift-z': 0.008, 'brow-r-shift-z': 0.008 }
const BEAMING = { 'smile-scale-x': 1.35, 'smile-scale-z': 1.35 }
const DIP = { 'head-nod': -5, 'body-nod': -2 }
const SQUASH = { 'body-scale-x': 1.02, 'body-scale-y': 1.02, 'body-scale-z': 0.97 }

/** A still pose, held by some changing amount. */
function held(pose: Readonly<Record<string, number>>, weight: (frame: number) => number): Pose {
  return Object.fromEntries(Object.entries(pose).map(([joint, value]) => [joint, (frame) => value * weight(frame)]))
}
/** The same for sizes, which multiply and rest at 1. */
function stretched(pose: Readonly<Record<string, number>>, weight: (frame: number) => number): Pose {
  return Object.fromEntries(
    Object.entries(pose).map(([joint, value]) => [joint, (frame) => 1 + (value - 1) * weight(frame)]),
  )
}

/** Shut fast, open slower. */
function blink(frame: number, at: number): number {
  const since = frame - at
  if (since < 0 || since >= 8) return 0
  return since < 2 ? since / 2 : 1 - (since - 2) / 6
}
const lids = (valueAt: ValueAt): Pose => ({ 'lid-l-nod': valueAt, 'lid-r-nod': valueAt })

/** A small dip before a big move. Peaks at 1, and is over when the move begins. */
function anticipate(frame: number, at: number, length: number): number {
  const share = Math.max(0, Math.min(1, (frame - (at - length)) / length))
  return Math.sin(Math.PI * share) ** 1.5
}

const Who = z.string()

function perform(score: Score, who: string, poses: readonly Pose[]): void {
  for (const pose of poses) {
    for (const [joint, valueAt] of Object.entries(pose)) score.control(`${who}.${joint}`).layer(valueAt)
  }
}

/** Is elsewhere, notices something above on the beat's word, and is struck by it on another. */
export const noticeWith = (noise: Noise) =>
  defineVerb({
    data: z.strictObject({ who: Who, struckOn: WordsKeySchema }),
    play({ who, struckOn }, score) {
      const lookAt = score.heard
      const struckAt = score.frameOf(struckOn)
      const [rising, falling] = [snapWith(0.25), snapWith(0.4)]
      const lift = (frame: number) => rising((frame - lookAt) / 11)
      const struck = (frame: number) => falling((frame - struckAt) / 8)
      const dip = (frame: number) => anticipate(frame, lookAt, 9)
      const agape = (from: number, by: number) => (frame: number) =>
        struck(frame) > 0.02 ? from + by * Math.min(1.1, struck(frame)) : 1
      perform(score, who, [
        alive(noise, 0.8, 0),
        held(DOWN, (frame) => 1 - lift(frame)),
        held(AWE, (frame) => 0.72 * lift(frame) + 0.28 * struck(frame)),
        held(DIP, dip),
        stretched(SQUASH, dip),
        lids((frame) => Math.max(blink(frame, lookAt - 1), blink(frame, struckAt + 26)) * 0.9 - 0.05 * struck(frame)),
        { 'mouth-scale-x': agape(0.35, 0.5), 'mouth-scale-z': agape(0.2, 0.7) },
      ])
      score.control(`${who}.head-nod`).layer(() => 0, { frame: lookAt, length: 11 })
    },
  })

const HEAD_LATE = 4
const BODY_LATE = 9
const FARTHEST_LOOK = 48

/** Watches something move, with the head a beat late, the body later, and brows that keep up. */
export const watchWith = (noise: Noise) =>
  defineVerb({
    data: z.strictObject({
      who: Who,
      on: PartSchema,
      stands: z.tuple([z.number(), z.number()]),
      facing: z.number(),
      nod: z.number(),
    }),
    play({ who, on, stands: [x, y], facing, nod }, score) {
      const place = score.place(on, { lateFrames: BODY_LATE })
      const look = (frame: number) => bearing(place(frame), x, y, facing)
      const late = (frame: number) => look(frame - HEAD_LATE)
      perform(score, who, [
        alive(noise, 0.25, 7),
        {
          'head-look': (frame) => late(frame) * 0.75,
          'head-nod': () => nod,
          'head-tilt': (frame) => late(frame) * 0.1,
          'body-look': (frame) => look(frame - BODY_LATE) * 0.22,
          'body-nod': () => -5,
          'brow-l-shift-z': (frame) => 0.004 + 0.00012 * look(frame),
          'brow-r-shift-z': (frame) => 0.004 - 0.00012 * look(frame),
        },
        lids(() => -0.16),
      ])
    },
  })

/** How far to turn the head to see a place, in degrees. */
function bearing([x, y]: Place, standsX: number, standsY: number, facing: number): number {
  const turn = (Math.atan2(x - standsX, -(y - standsY)) * 180) / Math.PI - facing
  return Math.max(-FARTHEST_LOOK, Math.min(FARTHEST_LOOK, turn))
}

/** Pleased by something, and stays so. */
export const delight = defineVerb({
  data: z.strictObject({ who: Who }),
  play({ who }, score) {
    const arriving = snapWith(0.4)
    const pleased = (frame: number) => arriving((frame - score.heard) / 10)
    perform(score, who, [held(DELIGHT, pleased), stretched(BEAMING, pleased), lids((frame) => 0.14 * pleased(frame))])
  },
})

/** Once on the beat, or some frames before the shot ends, which is only known when every action has been told. */
export const blinks = defineVerb({
  data: z.strictObject({ who: Who, beforeEnd: z.int().optional() }),
  play({ who, beforeEnd }, score) {
    const at = (durationInFrames: number) => (beforeEnd === undefined ? score.heard : durationInFrames - beforeEnd)
    perform(score, who, [lids((frame, { durationInFrames }) => 1.05 * blink(frame, at(durationInFrames)))])
  },
})
