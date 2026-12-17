import type { Profile } from './profile'
import type { Rectangle } from './rectangle'
import type { CutShot, PlacedLabel } from './scene-plan'
import type { Survey } from './survey'

export interface LabelBox extends Rectangle {
  readonly label: PlacedLabel
  readonly lines: readonly string[]
}

/** Of the type size, for the widest faces we use. */
const LETTER_WIDTH = 0.5
const LABEL_GAP_PX = 34
const LABEL_WIDTH_PX = 400

/** Where each label sits. The film and the checks share this, so what is checked is what is drawn. */
export function layOutLabels(shot: CutShot, survey: Survey, profile: Profile): LabelBox[] {
  return shot.labels.flatMap((label) => {
    const middle = Math.floor((label.startFrame + Math.min(label.endFrame, shot.scene.durationInFrames - 1)) / 2)
    const anchor = survey.anchors[label.target]?.[middle]
    if (!anchor) return []
    const lines = wrapLabel(label.text, profile.type.labelPx)
    const size = sizeOf(lines, profile.type)
    const beside = placeBeside(anchor, label.side, size)
    return [{ label, lines, ...size, ...slideIntoView(beside, label.side, size, profile.frame.safeArea) }]
  })
}

/** Room to keep clear above or below a subject, so its label never lands on it. */
export function labelRoom(text: string, type: Profile['type']): number {
  return LABEL_GAP_PX + sizeOf(wrapLabel(text, type.labelPx), type).height
}

type Size = Pick<Rectangle, 'width' | 'height'>
type Corner = Pick<Rectangle, 'left' | 'top'>

function sizeOf(lines: readonly string[], { labelPx, labelLineHeight }: Profile['type']): Size {
  const longest = Math.max(...lines.map(({ length }) => length))
  return {
    width: Math.ceil(longest * labelPx * LETTER_WIDTH),
    height: Math.ceil(lines.length * labelPx * labelLineHeight),
  }
}

function placeBeside(
  [left, top, right, bottom]: readonly [number, number, number, number],
  side: PlacedLabel['side'],
  { width, height }: Size,
): Corner {
  const across = (left + right - width) / 2
  const down = (top + bottom - height) / 2
  switch (side) {
    case 'left':
      return { left: left - LABEL_GAP_PX - width, top: down }
    case 'right':
      return { left: right + LABEL_GAP_PX, top: down }
    case 'above':
      return { left: across, top: top - LABEL_GAP_PX - height }
    case 'below':
      return { left: across, top: bottom + LABEL_GAP_PX }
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

function wrapLabel(text: string, labelPx: number): string[] {
  const lettersPerLine = Math.floor(LABEL_WIDTH_PX / (labelPx * LETTER_WIDTH))
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`
    if (lines.length > 0 && longer.length <= lettersPerLine) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}
