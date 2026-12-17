import type { Framing, StagePlan } from '@wonderframe/standard'
import {
  about,
  after,
  between,
  facingFrom,
  minus,
  partWay,
  plus,
  radians,
  type Turn,
  times,
  turned,
  undone,
  type Vector,
} from './algebra'
import type { Scene } from './scene'

/* Where to stand so that a subject is framed as the profile says, which every renderer works out for itself. */

const FILM_HEIGHT_MM = 36
const FRAMES_BETWEEN_LOOKS = 5
const FITTING_STEPS = 24
const FIRST_DISTANCE = 10

interface View {
  readonly place: Vector
  readonly turn: Turn
  readonly focal: number
  readonly centre: Vector
}

/** One frame's camera. */
export class Eye {
  /** Pixels from the middle of the picture for every unit across, one unit away. */
  private readonly zoom: number

  constructor(
    readonly place: Vector,
    private readonly turn: Turn,
    focal: number,
    private readonly size: StagePlan['size'],
  ) {
    this.zoom = (size.height / FILM_HEIGHT_MM) * focal
  }

  /** Pixels from the left and from the top, and how far away. Behind the camera is less than 0. */
  project(point: Vector): Vector {
    const [across, up, back] = turned(undone(this.turn), minus(point, this.place))
    const { width, height } = this.size
    return [width / 2 + (across / -back) * this.zoom, height / 2 - (up / -back) * this.zoom, -back]
  }

  /** The way to look through a spot in the picture. */
  through(x: number, y: number): Vector {
    const { width, height } = this.size
    return turned(this.turn, [(x - width / 2) / this.zoom, (height / 2 - y) / this.zoom, -1])
  }
}

export class Camera {
  private readonly views: readonly View[]

  constructor(
    private readonly plan: StagePlan,
    private readonly scene: Scene,
  ) {
    const last = plan.durationInFrames - 1
    this.views = plan.camera.map(({ frame, length, on, framing }, index) => {
      const leaves = plan.camera[index + 1]?.frame ?? last
      const corners: Vector[] = []
      const arrives = index === 0 ? 0 : Math.min(frame + length, last)
      for (let at = arrives; at <= (index === 0 ? 0 : leaves); at += FRAMES_BETWEEN_LOOKS) {
        corners.push(...scene.corners(on, at))
      }
      return this.frameUp(corners, framing)
    })
  }

  at(frame: number): Eye {
    const { plan } = this
    const key = frame - plan.firstKey
    const [opening, ...later] = this.views
    if (!opening) throw new Error(`${plan.id} has no camera`)
    let view = opening
    for (const [index, next] of later.entries()) view = towards(view, next, plan.camera[index + 1]?.progress[key] ?? 0)
    view = this.moved(view, key)
    const place = between(view.place, this.gaze(key), plan.creep * (plan.elapsed[key] ?? 0))
    return new Eye(place, view.turn, view.focal, plan.size)
  }

  /** What the viewer should be looking at. */
  private gaze(key: number): Vector {
    const { attention, durationInFrames } = this.plan
    const [first, ...later] = attention.map(({ frame, length, on, progress }) => ({
      place: this.scene.middle(on, Math.min(frame + length, durationInFrames - 1)),
      share: progress[key] ?? 0,
    }))
    return later.reduce((gaze, { place, share }) => between(gaze, place, share), first?.place ?? [0, 0, 0])
  }

  private moved(view: View, key: number): View {
    const { around, size } = this.plan
    const {
      orbit = 0,
      rise = 0,
      distance = 1,
      across = 0,
      up = 0,
      lens = 1,
    } = Object.fromEntries(Object.entries(around).map(([name, track]) => [name, track[key]]))
    const right = turned(view.turn, [1, 0, 0])
    const swing = after(about([0, 0, 1], orbit), about(right, -rise))
    const turn = after(swing, view.turn)
    const offset = times(turned(swing, minus(view.place, view.centre)), distance)
    const tall = (turned(undone(turn), offset)[2] * FILM_HEIGHT_MM) / view.focal
    const shift = turned(turn, [(across * tall * size.width) / size.height, up * tall, 0])
    return { ...view, turn, place: plus(plus(view.centre, offset), shift), focal: view.focal * lens }
  }

  /** Steps back until the subject fills its share of the picture area, then centres it there. */
  private frameUp(corners: readonly Vector[], { around, above, focal, fill }: Framing): View {
    const { size, pictureArea: area } = this.plan
    const [side, height] = [radians(around), radians(above)]
    const away: Vector = [Math.sin(side) * Math.cos(height), -Math.cos(side) * Math.cos(height), Math.sin(height)]
    const turn = facingFrom(away)
    const centre = times(corners.reduce(plus, [0, 0, 0]), 1 / corners.length)
    const middle = [area.left + area.width / 2, area.top + area.height / 2] as const
    const perUnit = (size.height / FILM_HEIGHT_MM) * focal
    let place = plus(centre, times(away, FIRST_DISTANCE))
    for (let step = 0; step < FITTING_STEPS; step += 1) {
      const eye = new Eye(place, turn, focal, size)
      const seen = corners.map((corner) => eye.project(corner))
      const [left, right] = [Math.min(...seen.map(([x]) => x)), Math.max(...seen.map(([x]) => x))]
      const [top, bottom] = [Math.min(...seen.map(([, y]) => y)), Math.max(...seen.map(([, y]) => y))]
      const [, , depth] = eye.project(centre)
      const grow = Math.max((right - left) / (area.width * fill), (bottom - top) / (area.height * fill))
      const shift: Vector = [
        (((left + right) / 2 - middle[0]) / perUnit) * depth,
        ((middle[1] - (top + bottom) / 2) / perUnit) * depth,
        0,
      ]
      place = plus(plus(place, turned(turn, shift)), times(away, depth * (grow - 1)))
    }
    return { place, turn, focal, centre }
  }
}

function towards(one: View, other: View, share: number): View {
  return {
    place: between(one.place, other.place, share),
    turn: partWay(one.turn, other.turn, share),
    focal: one.focal + (other.focal - one.focal) * share,
    centre: between(one.centre, other.centre, share),
  }
}
