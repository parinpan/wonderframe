import type { CutShot, Focus } from '../cut'
import { type Edges, ScreenBox } from '../rectangle'
import { type Sight, shareShown } from '../sight'
import { type Style, wholePicture } from '../style'
import type { Finding, ShotCheck } from './shot-check'

interface Window {
  readonly from: number
  /** Not included. */
  readonly to: number
}

/** Whatever the viewer is told to look at must be uncovered, large enough and inside the safe area. */
export class SubjectCheck implements ShotCheck {
  constructor(private readonly style: Pick<Style, 'format' | 'standards'>) {}

  examine(shot: CutShot, sight: Sight): Finding[] {
    const { id, durationInFrames, layers } = shot
    return layers.flatMap(({ content: { subjects = [] } }, layer) =>
      subjects.flatMap((focus, index) => {
        const window = heldWindow(focus, subjects[index + 1]?.frame ?? durationInFrames, durationInFrames)
        const boxes = (sight.anchors[focus.on] ?? []).slice(window.from, window.to)
        const name = `${id}: "${focus.on}"`
        const shown = boxes.map((box, after) =>
          box ? shareShown(shot, layer, box, window.from + after, wholePicture(this.style.format)) : 1,
        )
        return [
          ...this.hiddenFinding(name, hiddenWhile(sight.hidden[focus.on] ?? [], shown, window)),
          ...maskedFinding(name, shot, layer),
          ...this.smallFinding(name, boxes),
          ...this.outsideFinding(name, boxes),
        ]
      }),
    )
  }

  private hiddenFinding(name: string, worst: number): Finding[] {
    if (worst <= this.style.standards.mostHidden) return []
    return [{ check: 'subject-hidden', text: `${name} is ${Math.round(worst * 100)}% hidden while it is the subject` }]
  }

  private smallFinding(name: string, boxes: readonly (Edges | null)[]): Finding[] {
    const smallest = Math.min(Infinity, ...boxes.map((box) => (box ? ScreenBox.fromEdges(box).longestSide : 0)))
    if (smallest >= this.style.standards.smallestSubjectPx) return []
    return [{ check: 'subject-small', text: `${name} shrinks to ${Math.round(smallest)} px while it is the subject` }]
  }

  private outsideFinding(name: string, boxes: readonly (Edges | null)[]): Finding[] {
    const shares = boxes.map((box) => (box ? 1 - ScreenBox.fromEdges(box).shareInside(this.style.format.safeArea) : 1))
    const worst = Math.max(0, ...shares)
    if (worst <= this.style.standards.mostOutside) return []
    const text = `${name} has ${Math.round(worst * 100)}% outside the safe area while it is the subject`
    return [{ check: 'subject-outside', text }]
  }
}

/** The most a subject is ever hidden, by things in its own layer and by other layers together. */
function hiddenWhile(samples: Sight['hidden'][string], shown: readonly number[], { from, to }: Window): number {
  const inside = samples.filter(([frame]) => frame >= from && frame < to)
  const latest = samples.findLast(([frame]) => frame < to)
  const judged = inside.length === 0 && latest ? [latest] : inside
  const worst = shown.map((share, index) => {
    const [, covered = 0] = judged.findLast(([frame]) => frame <= from + index) ?? judged[0] ?? []
    return 1 - (1 - covered) * share
  })
  return Math.max(0, ...worst)
}

/** Nothing here looks at pictures, so nobody but a person can say what a picture used as a mask leaves out. */
function maskedFinding(name: string, { layers }: CutShot, layer: number): Finding[] {
  const mask = layers[layer]?.mask
  if (!mask || !('picture' in mask)) return []
  return [{ check: 'subject-masked', text: `${name} is seen through a picture, so look whether it can be seen` }]
}

/** The frames a subject holds the eye, once the eye has arrived. Never empty, so nothing escapes the checks. */
function heldWindow({ frame, length }: Focus, nextFrame: number, duration: number): Window {
  const from = Math.min(frame + length, duration - 1)
  return { from, to: Math.max(from + 1, nextFrame) }
}
