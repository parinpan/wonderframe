import { type Edges, ScreenBox } from '../rectangle'
import type { AttentionMoment, CutShot } from '../scene-plan'
import type { Style } from '../style'
import type { Survey } from '../survey'
import type { Finding, ShotCheck } from './shot-check'

interface Window {
  readonly from: number
  /** Not included. */
  readonly to: number
}

/** Whatever the viewer is told to look at must be uncovered, large enough and inside the safe area. */
export class SubjectCheck implements ShotCheck {
  constructor(private readonly style: Pick<Style, 'format' | 'standards'>) {}

  examine({ scene }: CutShot, survey: Survey): Finding[] {
    return scene.attention.flatMap((moment, index) => {
      const window = heldWindow(
        moment,
        scene.attention[index + 1]?.frame ?? scene.durationInFrames,
        scene.durationInFrames,
      )
      const boxes = (survey.anchors[moment.on] ?? []).slice(window.from, window.to)
      const name = `${scene.id}: "${moment.on}"`
      return [
        ...this.hiddenFinding(name, survey.hidden[moment.on] ?? [], window),
        ...this.smallFinding(name, boxes),
        ...this.outsideFinding(name, boxes),
      ]
    })
  }

  private hiddenFinding(name: string, samples: Survey['hidden'][string], { from, to }: Window): Finding[] {
    const inside = samples.filter(([frame]) => frame >= from && frame < to)
    const latest = samples.findLast(([frame]) => frame < to)
    const judged = inside.length === 0 && latest ? [latest] : inside
    const worst = Math.max(0, ...judged.map(([, share]) => share))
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

/** The frames a subject holds the eye, once the eye has arrived. Never empty, so nothing escapes the checks. */
function heldWindow({ frame, length }: AttentionMoment, nextFrame: number, duration: number): Window {
  const from = Math.min(frame + length, duration - 1)
  return { from, to: Math.max(from + 1, nextFrame) }
}
