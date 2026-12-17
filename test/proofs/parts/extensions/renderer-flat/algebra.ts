/* As much of three dimensions as this renderer needs. Heights are z. */

export type Vector = readonly [x: number, y: number, z: number]
export type Turn = readonly [x: number, y: number, z: number, w: number]

/** Where something is, how it is turned and how large it is, seen from whatever it belongs to. */
export interface Frame {
  readonly at: Vector
  readonly turn: Turn
  readonly size: number
}

export const STILL: Turn = [0, 0, 0, 1]
export const HERE: Frame = { at: [0, 0, 0], turn: STILL, size: 1 }
const UP: Vector = [0, 0, 1]

export const plus = ([a, b, c]: Vector, [x, y, z]: Vector): Vector => [a + x, b + y, c + z]
export const times = ([x, y, z]: Vector, by: number): Vector => [x * by, y * by, z * by]
export const minus = (one: Vector, other: Vector): Vector => plus(one, times(other, -1))
export const dot = ([a, b, c]: Vector, [x, y, z]: Vector): number => a * x + b * y + c * z
export const cross = ([a, b, c]: Vector, [x, y, z]: Vector): Vector => [b * z - c * y, c * x - a * z, a * y - b * x]
export const unit = (vector: Vector): Vector => times(vector, 1 / Math.hypot(...vector))
export const between = (one: Vector, other: Vector, share: number): Vector => plus(one, times(minus(other, one), share))
export const radians = (degrees: number): number => (degrees / 180) * Math.PI

export function turned([x, y, z, w]: Turn, vector: Vector): Vector {
  const axis: Vector = [x, y, z]
  const once = times(cross(axis, vector), 2)
  return plus(plus(vector, times(once, w)), cross(axis, once))
}

/** The second turn first, then this one. */
export function after([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn {
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ]
}

export const undone = ([x, y, z, w]: Turn): Turn => [-x, -y, -z, w]

export function about(axis: Vector, degrees: number): Turn {
  const half = radians(degrees) / 2
  return [...times(unit(axis), Math.sin(half)), Math.cos(half)]
}

/** Degrees around x, then y, then z. */
export function inDegrees([x, y, z]: Vector): Turn {
  return after(about(UP, z), after(about([0, 1, 0], y), about([1, 0, 0], x)))
}

export function partWay(one: Turn, other: Turn, share: number): Turn {
  const cosine = one.reduce((sum, value, index) => sum + value * (other[index] ?? 0), 0)
  const nearer = cosine < 0 ? other.map((value) => -value) : other
  const angle = Math.acos(Math.min(1, Math.abs(cosine)))
  const weight = (part: number) => (angle < 1e-6 ? part : Math.sin(part * angle) / Math.sin(angle))
  const mixed = one.map((value, index) => value * weight(1 - share) + (nearer[index] ?? 0) * weight(share))
  const length = Math.hypot(...mixed)
  const [x = 0, y = 0, z = 0, w = 1] = mixed.map((value) => value / length)
  return [x, y, z, w]
}

/** How a camera stands upright when its back is to `away`. A camera looks along its own -z. */
export function facingFrom(away: Vector): Turn {
  const back = unit(away)
  const right = unit(cross(UP, back))
  const above = cross(back, right)
  // Turn the camera so that its back points the right way, then roll it until its right is level.
  const tip = shortest(UP, back)
  const level = shortest(turned(tip, [1, 0, 0]), right, back)
  return dot(turned(after(level, tip), [0, 1, 0]), above) > 0
    ? after(level, tip)
    : after(about(back, 180), after(level, tip))
}

/** The least turn that takes one direction to another. `spare` is the axis for a half turn, where any would do. */
function shortest(from: Vector, to: Vector, spare: Vector = [1, 0, 0]): Turn {
  const cosine = dot(from, to)
  if (cosine < -0.999999) return about(spare, 180)
  const [x, y, z] = cross(from, to)
  const length = Math.hypot(x, y, z, 1 + cosine)
  return [x / length, y / length, z / length, (1 + cosine) / length]
}

export function within({ at, turn, size }: Frame, point: Vector): Vector {
  return plus(at, times(turned(turn, point), size))
}

/** Where a point is, seen from a frame. */
export function seenIn({ at, turn, size }: Frame, point: Vector): Vector {
  return times(turned(undone(turn), minus(point, at)), 1 / size)
}

export function nested(outer: Frame, inner: Frame): Frame {
  return { at: within(outer, inner.at), turn: after(outer.turn, inner.turn), size: outer.size * inner.size }
}
