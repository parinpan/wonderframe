import { PerspectiveCamera, Vector3 } from 'three'
import { EPISODE_FORMAT } from '@wonderframe/core'

type Point = readonly [number, number, number]

interface ShotFraming {
  readonly position: Point
  readonly target: Point
  readonly fov: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixPoint = (a: Point, b: Point, t: number): Point => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

/** Where the camera is at one instant, and where things land on screen. */
export class Shot {
  constructor(readonly framing: ShotFraming) {}

  /**
   * Blend towards another shot. Distance changes by ratio, not by amount, so a
   * pull-back across very different scales feels even from start to finish. The
   * target keeps pace with the distance, so the subject never leaves the frame.
   */
  towards(other: Shot, progress: number): Shot {
    const [from, to] = [this.offset(), other.offset()]
    const [nearest, farthest] = [from.length(), to.length()]
    const distance = nearest ** (1 - progress) * farthest ** progress
    const distanceChanges = Math.abs(farthest / nearest - 1) > 1e-6
    const targetProgress = distanceChanges ? (distance - nearest) / (farthest - nearest) : progress
    const target = mixPoint(this.framing.target, other.framing.target, targetProgress)
    const direction = from.normalize().lerp(to.normalize(), progress).normalize()
    return new Shot({
      target,
      position: [
        target[0] + direction.x * distance,
        target[1] + direction.y * distance,
        target[2] + direction.z * distance,
      ],
      fov: mix(this.framing.fov, other.framing.fov, progress),
    })
  }

  aim(camera: PerspectiveCamera, aspect: number): void {
    const distance = this.offset().length()
    camera.fov = this.framing.fov
    camera.aspect = aspect
    camera.near = distance / 100
    camera.far = distance * 100
    camera.position.set(...this.framing.position)
    camera.up.set(0, 1, 0)
    camera.lookAt(...this.framing.target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  /** Pixel position of a point in a full-size frame. */
  project(point: Point): { readonly x: number; readonly y: number } {
    const { width, height } = EPISODE_FORMAT
    const camera = new PerspectiveCamera()
    this.aim(camera, width / height)
    const projected = new Vector3(...point).project(camera)
    return { x: ((projected.x + 1) / 2) * width, y: ((1 - projected.y) / 2) * height }
  }

  /** How many pixels a length covers at a point, measured across the view. */
  pixelsFor(length: number, point: Point): number {
    const { height } = EPISODE_FORMAT
    const distance = new Vector3(...this.framing.position).distanceTo(new Vector3(...point))
    return (length / (2 * distance * Math.tan((this.framing.fov * Math.PI) / 360))) * height
  }

  private offset(): Vector3 {
    return new Vector3(...this.framing.position).sub(new Vector3(...this.framing.target))
  }
}
