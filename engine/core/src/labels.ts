import type { Rectangle } from './rectangle'
import type { CutShot, PlacedLabel } from './scene-plan'
import type { Style } from './style'
import type { Survey } from './survey'

export interface LabelBox extends Rectangle {
  readonly label: PlacedLabel
  readonly lines: readonly string[]
}

type LabelType = Style['type']['labels']

/** Where each label sits. The film and the checks share this, so what is checked is what is drawn. */
export function layOutLabels(shot: CutShot, survey: Survey, style: Style): LabelBox[] {
  const type = style.type.labels
  return shot.labels.flatMap((label) => {
    const middle = Math.floor((label.startFrame + Math.min(label.endFrame, shot.scene.durationInFrames - 1)) / 2)
    const anchor = survey.anchors[label.target]?.[middle]
    if (!anchor) return []
    const lines = wrapLabel(label.text, type)
    const size = sizeOf(lines, type)
    const beside = placeBeside(anchor, label.side, size, type.gapPx)
    return [{ label, lines, ...size, ...slideIntoView(beside, label.side, size, style.format.safeArea) }]
  })
}

/** Room to keep clear above or below a subject, so its label never lands on it. */
export function labelRoom(text: string, type: LabelType): number {
  return type.gapPx + sizeOf(wrapLabel(text, type), type).height
}

type Size = Pick<Rectangle, 'width' | 'height'>
type Corner = Pick<Rectangle, 'left' | 'top'>

function sizeOf(lines: readonly string[], { px, lineHeight, letterWidth }: LabelType): Size {
  const longest = Math.max(...lines.map(({ length }) => length))
  return {
    width: Math.ceil(longest * px * letterWidth),
    height: Math.ceil(lines.length * px * lineHeight),
  }
}

function placeBeside(
  [left, top, right, bottom]: readonly [number, number, number, number],
  side: PlacedLabel['side'],
  { width, height }: Size,
  gap: number,
): Corner {
  const across = (left + right - width) / 2
  const down = (top + bottom - height) / 2
  switch (side) {
    case 'left':
      return { left: left - gap - width, top: down }
    case 'right':
      return { left: right + gap, top: down }
    case 'above':
      return { left: across, top: top - gap - height }
    case 'below':
      return { left: across, top: bottom + gap }
  }
}

/** Slide along the edge to stay readable, but never towards the thing being named. */
function slideIntoView(corner: Corner, side: PlacedLabel['side'], size: Size, area: Rectangle): Corner {
  const isBeside = side === 'left' || side === 'right'
  return isBeside
    ? { ...corner, top: clamp(corner.top, area.top, area.top + area.height - size.height) }
    : { ...corner, left: clamp(corner.left, area.left, area.left + area.width - size.width) }
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, high))
}

function wrapLabel(text: string, { px, widthPx, letterWidth }: LabelType): string[] {
  const lettersPerLine = Math.floor(widthPx / (px * letterWidth))
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`
    if (lines.length > 0 && longer.length <= lettersPerLine) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
