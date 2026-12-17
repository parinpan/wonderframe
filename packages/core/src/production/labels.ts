import type { CutShot, PlacedLabel } from './compiler'
import type { Profile, Rectangle } from './profile'
import type { Survey } from './survey'

export interface LabelBox extends Rectangle {
  readonly label: PlacedLabel
  readonly lines: readonly string[]
}

const LETTER_WIDTH = 0.5 // of the type size, for the widest faces we use
const LINE_HEIGHT = 1.15
const LABEL_GAP = 34
const LABEL_WIDTH = 400

/** Room to keep clear above or below a subject, so its label never lands on it. */
export function labelRoom(text: string, { labelPx }: Profile['type']): number {
  return LABEL_GAP + Math.ceil(wrap(text, lettersPerLine(labelPx)).length * labelPx * LINE_HEIGHT)
}

function lettersPerLine(labelPx: number): number {
  return Math.floor(LABEL_WIDTH / (labelPx * LETTER_WIDTH))
}

/** Where each label sits. The film and the checks share this, so what is checked is what is drawn. */
export function layOutLabels(shot: CutShot, survey: Survey, { type, frame }: Profile): LabelBox[] {
  return shot.labels.flatMap((label) => {
    const middle = Math.floor((label.startFrame + Math.min(label.endFrame, shot.scene.durationInFrames - 1)) / 2)
    const anchor = survey.anchors[label.target]?.[middle]
    if (!anchor) return []
    const lines = wrap(label.text, lettersPerLine(type.labelPx))
    const width = Math.ceil(Math.max(...lines.map(({ length }) => length)) * type.labelPx * LETTER_WIDTH)
    const height = Math.ceil(lines.length * type.labelPx * LINE_HEIGHT)
    const [left, top, right, bottom] = anchor
    const across = (left + right - width) / 2
    const down = (top + bottom - height) / 2
    const place = {
      left: { left: left - LABEL_GAP - width, top: down },
      right: { left: right + LABEL_GAP, top: down },
      above: { left: across, top: top - LABEL_GAP - height },
      below: { left: across, top: bottom + LABEL_GAP },
    }[label.side]
    const { safeArea } = frame
    // Slide along the edge to stay readable, but never towards the thing being named.
    const slide = (value: number, low: number, room: number) => Math.max(low, Math.min(value, low + room))
    const steady =
      label.side === 'left' || label.side === 'right'
        ? { ...place, top: slide(place.top, safeArea.top, safeArea.height - height) }
        : { ...place, left: slide(place.left, safeArea.left, safeArea.width - width) }
    return [{ label, lines, width, height, ...steady }]
  })
}

function wrap(text: string, letters: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= letters) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}
