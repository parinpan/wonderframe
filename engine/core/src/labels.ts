import type { CutShot, PlacedLabel, PlacedTitle } from './cut'
import type { Edges, Rectangle } from './rectangle'
import type { Sight } from './sight'
import { pictureArea, type Style } from './style'

export interface LabelBox extends Rectangle {
  readonly label: PlacedLabel
  readonly lines: readonly string[]
  /** Where the thing it names is, on each frame the label shows. Null when it is behind the camera. */
  readonly subject: readonly (Edges | null)[]
}

export interface TitleBox extends Rectangle {
  readonly title: PlacedTitle
  readonly lines: readonly string[]
}

type LabelType = Style['type']['labels']
/** What any written words need for their size to be known. */
type Lettering = Pick<LabelType, 'px' | 'lineHeight' | 'letterWidth' | 'widthPx'>

/** Where each label sits, and what it points at. Checks and films both use this, so what is checked is what is drawn. */
export function layOutLabels(shot: CutShot, sight: Sight, style: Style): LabelBox[] {
  const type = style.type.labels
  return shot.labels.flatMap((label) => {
    const seen = sight.anchors[label.target] ?? []
    const middle = Math.floor((label.startFrame + Math.min(label.endFrame, shot.durationInFrames - 1)) / 2)
    const anchor = seen[middle]
    if (!anchor) return []
    const lines = wrapLabel(label.text, type)
    const size = sizeOf(lines, type)
    const beside = placeBeside(anchor, label.side, size, type.gapPx)
    const subject = seen.slice(label.startFrame, label.endFrame)
    return [{ label, lines, subject, ...size, ...slideIntoView(beside, label.side, size, style.format.safeArea) }]
  })
}

/** Where each title sits, clear of the captions. */
export function layOutTitles({ titles }: CutShot, style: Style): TitleBox[] {
  const type = style.type.titles
  if (!type) return []
  const area = pictureArea(style)
  return titles.map((title) => {
    const lines = wrapLabel(title.text, type)
    const size = sizeOf(lines, type)
    const spare = area.height - size.height
    const down = { top: 0, middle: spare / 2, bottom: spare }[title.place]
    return { title, lines, ...size, left: area.left + (area.width - size.width) / 2, top: area.top + down }
  })
}

/** Room to keep clear above or below a subject, so its label never lands on it. */
export function labelRoom(text: string, type: LabelType): number {
  return type.gapPx + sizeOf(wrapLabel(text, type), type).height
}

type Size = Pick<Rectangle, 'width' | 'height'>
type Corner = Pick<Rectangle, 'left' | 'top'>

function sizeOf(lines: readonly string[], { px, lineHeight, letterWidth }: Lettering): Size {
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

function wrapLabel(text: string, { px, widthPx, letterWidth }: Lettering): string[] {
  const lettersPerLine = Math.floor(widthPx / (px * letterWidth))
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`
    if (lines.length > 0 && longer.length <= lettersPerLine) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
