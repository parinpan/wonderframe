import { AnchorSchema, defineLayer, FramingSchema, splitTarget, type Track } from '@wonderframe/core'
import { z } from 'zod'
import { cameraControls } from '../stage/camera'
import { CastSchema, PartSchema, StageCast } from '../stage/cast'
import type { StagePlan } from '../stage/plan'
import { type SettledTracks, StageTracks } from '../stage/tracks'

/** A set, a cast and a camera, for any renderer that can draw them in three dimensions. */
export default defineLayer({
  data: z.strictObject({
    set: PartSchema,
    cast: CastSchema,
    camera: z.strictObject({ on: AnchorSchema, framing: FramingSchema }),
  }),
  open({ set, cast: members, camera: opening }, { name, id, size, style, catalogue, report }) {
    const cast = new StageCast(name, { set, cast: members }, catalogue, report)
    const tracks = new StageTracks(opening, cast, style.framings, report)
    const around = cameraControls(name)
    let settled: SettledTracks | undefined
    const settle = () => {
      settled ??= tracks.settle()
      return settled
    }
    return {
      members: cast.members,
      parts: cast.anchors,
      controls: [...cast.controls, ...around],
      pen: () => tracks.pen(),
      happenings: () => settle().happenings,
      end: () => settle().end,
      finish({ frames, durationInFrames, clear, labelled, track, isMoved }) {
        cast.requireAnchor(cast.lead)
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
          stageFor: cast.lead,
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
