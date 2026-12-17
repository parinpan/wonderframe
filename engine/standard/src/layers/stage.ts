import {
  AnchorSchema,
  defineLayer,
  FramingSchema,
  lookUp,
  NameSchema,
  splitTarget,
  type Track,
} from '@wonderframe/core'
import { z } from 'zod'
import { cameraControls } from '../stage/camera'
import { CastSchema, PartSchema, StageCast } from '../stage/cast'
import type { StagePlan } from '../stage/plan'
import { type SettledTracks, StageTracks } from '../stage/tracks'

const NONE = 'none'

/** What a profile may say about stages. Films ask for each by name, and any 3D renderer understands the numbers. */
const StageLookSchema = z.strictObject({
  framings: z
    .record(
      NameSchema,
      z.strictObject({
        around: z.number(),
        above: z.number(),
        focal: z.number().positive(),
        fstop: z.number().positive(),
        fill: z.number().positive(),
      }),
    )
    .default({}),
  /** How much closer the camera comes during a whole shot, as a share of the distance. */
  creeps: z.record(NameSchema, z.number()).default({}),
})

/** A set, a cast and a camera, for any renderer that can draw them in three dimensions. */
export default defineLayer({
  data: z.strictObject({
    set: PartSchema,
    cast: CastSchema,
    camera: z.strictObject({ on: AnchorSchema, framing: FramingSchema }),
    /** Whatever the profile calls it. `none` is a choice too, here and below. */
    light: NameSchema.meta({ id: 'Light' }),
    lightFor: AnchorSchema,
    guide: NameSchema.meta({ id: 'Guide' }),
    creep: NameSchema.meta({ id: 'Creep' }),
  }),
  look: StageLookSchema,
  open(
    { set, cast: members, camera: opening, light, lightFor, guide, creep },
    { name, id, size, style, look, catalogue, report },
  ) {
    const cast = new StageCast(name, { set, cast: members }, catalogue, report)
    const tracks = new StageTracks(opening, cast, look.framings, report)
    const around = cameraControls(name)
    const closer = creep === NONE ? 0 : lookUp(look.creeps, creep)
    if (closer === undefined) report(`the profile has no creep "${creep}"`)
    let settled: SettledTracks | undefined
    const settle = () => {
      settled ??= tracks.settle()
      return settled
    }
    return {
      members: cast.members,
      parts: cast.anchors,
      controls: [...cast.controls, ...around],
      names: { Framing: Object.keys(look.framings), Creep: [NONE, ...Object.keys(look.creeps)] },
      pen: () => tracks.pen(),
      happenings: () => settle().happenings,
      end: () => settle().end,
      finish({ frames, durationInFrames, clear, labelled, track, isMoved }) {
        cast.requireAnchor(lightFor)
        const { camera, attention } = settle().play(frames)
        const watched = [...camera, ...attention].map(({ on }) => on)
        const plan: StagePlan = {
          id,
          name,
          fps: style.format.fps,
          durationInFrames,
          size,
          pictureArea: clear(),
          set: cast.resolveSet(),
          cast: cast.resolveMembers(),
          light: light === NONE ? null : light,
          lightFor,
          guide: guide === NONE ? null : guide,
          creep: closer ?? 0,
          firstKey: frames.first,
          controls: byMember(cast.controls.map(({ target }) => [target, track(target)])),
          around: Object.fromEntries(
            around.filter(({ target }) => isMoved(target)).map(({ target }) => [splitTarget(target)[1], track(target)]),
          ),
          camera,
          attention,
          elapsed: frames.elapsed(),
          watch: [...new Set([...watched, ...labelled])],
        }
        const { subjects, views } = settle()
        return { plan, source: null, subjects, views }
      },
    }
  },
})

function byMember(
  tracks: readonly (readonly [target: string, values: Track])[],
): Record<string, Record<string, Track>> {
  const members: Record<string, Record<string, Track>> = {}
  for (const [target, values] of tracks) {
    const [alias, name] = splitTarget(target)
    members[alias] = { ...members[alias], [name]: values }
  }
  return members
}
