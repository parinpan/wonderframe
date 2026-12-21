/**
 * Time in whole frames. Everything here is a pure function of its arguments. A curve is any function from the share of
 * a movement's time to the share of its way; which curves exist is content, not the engine's choice.
 */
export type Curve = (share: number) => number

export interface Movement {
  readonly frame: number
  readonly length: number
  readonly curve: Curve
}

export class FrameClock {
  constructor(readonly fps: number) {}

  /** The frame at a moment in time. */
  at(seconds: number): number {
    return Math.round(seconds * this.fps)
  }

  /** How many frames something takes. Nothing takes none. */
  lasting(seconds: number): number {
    return Math.max(1, this.at(seconds))
  }
}

/** How far a movement has got by a frame. It is nowhere until it begins, whatever its curve says. */
export function progressOf({ frame: start, length, curve }: Movement, frame: number): number {
  return frame <= start ? 0 : curve((frame - start) / length)
}

export interface Key {
  readonly frame: number
  readonly value: number
}

/** The value of a keyed track on a frame: held before the first key and after the last, curved between two. */
export function valueAt(keys: readonly Key[], curve: Curve, frame: number): number {
  const after = keys.findIndex((key) => key.frame > frame)
  const from = keys[after === -1 ? keys.length - 1 : after - 1]
  const to = keys[after]
  if (from === undefined) return to?.value ?? 0
  if (to === undefined) return from.value
  const share = (frame - from.frame) / (to.frame - from.frame)
  return from.value + (to.value - from.value) * curve(share)
}
