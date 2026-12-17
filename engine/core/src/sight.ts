import type { CutShot, LayerPlan, Mask } from './cut'
import type { Edges, Rectangle } from './rectangle'

/** What a viewer could see of one shot: every part that anyone measured, in pixels of the whole picture. */
export interface Sight {
  /** On every frame. Null where it cannot be seen at all. */
  readonly anchors: Readonly<Record<string, readonly (Edges | null)[]>>
  /** Frames, and the share of it that something else in its own layer covers. */
  readonly hidden: Readonly<Record<string, readonly (readonly [frame: number, share: number])[]>>
}

/** Puts together what each layer showed, whoever measured it. `surveys` is by layer. */
export function sightOf(shot: CutShot, surveys: Readonly<Record<string, Sight>>): Sight {
  const anchors: Record<string, (Edges | null)[]> = {}
  const hidden: Record<string, Sight['hidden'][string]> = {}
  for (const { name, area, content } of shot.layers) {
    const survey = surveys[name]
    for (const [part, boxes] of Object.entries({ ...content.parts, ...survey?.anchors })) {
      anchors[part] = boxes.map((box) => box && moved(box, area))
    }
    Object.assign(hidden, survey?.hidden)
  }
  return { anchors, hidden }
}

const SAMPLES = 8

/** How much of a box in one layer reaches the viewer on a frame. None of what lies outside the picture does. */
export function shareSeen(shot: CutShot, index: number, box: Edges, frame: number, picture: Rectangle): number {
  const points = pointsIn(box)
  const inside = points.filter((point) => holds(picture, point))
  return (averageShown(shot, index, inside, frame) * inside.length) / points.length
}

/** The same, of the part that is inside the picture, for whoever judges the rest in another way. */
export function shareShown(shot: CutShot, index: number, box: Edges, frame: number, picture: Rectangle): number {
  const inside = pointsIn(box).filter((point) => holds(picture, point))
  return inside.length === 0 ? 1 : averageShown(shot, index, inside, frame)
}

/** After the layer's own opacity and mask, and whatever lies above it. */
function averageShown({ layers }: CutShot, index: number, points: readonly Point[], frame: number): number {
  const layer = layers[index]
  if (!layer || points.length === 0) return 0
  const above = layers.slice(index + 1)
  const shown = points.map((point) =>
    above.reduce(
      (share, cover) => share * (1 - (isBehind(cover, point) ? (cover.opacity[frame] ?? 1) : 0)),
      holds(layer.area, point) && isInMask(layer.mask, layer.area, point) ? (layer.opacity[frame] ?? 1) : 0,
    ),
  )
  return shown.reduce((sum, share) => sum + share, 0) / shown.length
}

type Point = readonly [x: number, y: number]

/** Whether a layer above hides a point. One that is clear in places counts as solid, unless its kind knows better. */
function isBehind({ area, mask, content: { covers } }: LayerPlan, point: Point): boolean {
  const solid = covers ? { ...covers, left: area.left + covers.left, top: area.top + covers.top } : area
  return holds(area, point) && holds(solid, point) && isInMask(mask, area, point)
}

/** A picture used as a mask counts as solid, because nothing here looks at pictures. */
function isInMask(mask: Mask | null, { left, top, width, height }: Rectangle, [x, y]: Point): boolean {
  if (!mask || 'picture' in mask) return true
  const across = Math.abs(x - left - width / 2)
  const down = Math.abs(y - top - height / 2)
  if (mask.shape === 'ellipse') return ((2 * across) / width) ** 2 + ((2 * down) / height) ** 2 <= 1
  const intoCorner = [across - width / 2 + mask.cornerPx, down - height / 2 + mask.cornerPx] as const
  return Math.min(...intoCorner) <= 0 || Math.hypot(...intoCorner) <= mask.cornerPx
}

/** Nothing here looks at pictures, so only a person can say what one used as a mask leaves out. */
export function isSeenThroughPicture(layer: LayerPlan | undefined): boolean {
  return layer?.mask !== null && layer?.mask !== undefined && 'picture' in layer.mask
}

function holds({ left, top, width, height }: Rectangle, [x, y]: Point): boolean {
  return x >= left && x <= left + width && y >= top && y <= top + height
}

function pointsIn([left, top, right, bottom]: Edges): Point[] {
  const steps = Array.from({ length: SAMPLES }, (_, step) => (step + 0.5) / SAMPLES)
  return steps.flatMap((down) =>
    steps.map((across): Point => [left + (right - left) * across, top + (bottom - top) * down]),
  )
}

function moved([left, top, right, bottom]: Edges, by: Rectangle): Edges {
  return [left + by.left, top + by.top, right + by.left, bottom + by.top]
}
