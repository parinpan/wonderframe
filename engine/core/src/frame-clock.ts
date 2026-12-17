/** Turns seconds into whole frames. */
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
