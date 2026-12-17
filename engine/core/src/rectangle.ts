export interface Rectangle {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export type Edges = readonly [left: number, top: number, right: number, bottom: number]

/** Where two rectangles overlap, if they do. */
export function commonPart(one: Rectangle, other: Rectangle): Rectangle | undefined {
  const left = Math.max(one.left, other.left)
  const top = Math.max(one.top, other.top)
  const width = Math.min(one.left + one.width, other.left + other.width) - left
  const height = Math.min(one.top + one.height, other.top + other.height) - top
  return width > 0 && height > 0 ? { left, top, width, height } : undefined
}

/** A rectangle on screen, in pixels from the top left, and the questions layout asks of it. */
export class ScreenBox implements Rectangle {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number

  constructor({ left, top, width, height }: Rectangle) {
    this.left = left
    this.top = top
    this.width = width
    this.height = height
  }

  static fromEdges([left, top, right, bottom]: Edges): ScreenBox {
    return new ScreenBox({ left, top, width: right - left, height: bottom - top })
  }

  get longestSide(): number {
    return Math.max(this.width, this.height)
  }

  /** How much of this box lies inside another, from 0 to 1. */
  shareInside(other: Rectangle): number {
    const across = Math.min(this.left + this.width, other.left + other.width) - Math.max(this.left, other.left)
    const down = Math.min(this.top + this.height, other.top + other.height) - Math.max(this.top, other.top)
    const area = Math.max(1, this.width * this.height)
    return (Math.max(0, across) * Math.max(0, down)) / area
  }

  /** True when the two overlap or come closer than `gap`. */
  touches(other: Rectangle, gap: number): boolean {
    return (
      this.left < other.left + other.width + gap &&
      other.left < this.left + this.width + gap &&
      this.top < other.top + other.height + gap &&
      other.top < this.top + this.height + gap
    )
  }
}
