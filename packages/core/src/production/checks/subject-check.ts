import { type Edges, type Rectangle, ScreenBox } from '../rectangle'
import type { AttentionMoment, CutShot } from '../scene-plan'
import type { Survey } from '../survey'
import type { Finding, ShotCheck } from './shot-check'

/** A subject more covered than this is not being shown. */
const MOST_HIDDEN = 0.4
/** Longest side, in pixels of a 1080-wide frame: about 3 mm on a phone. */
const SMALLEST_PX = 90
/** How much of a subject may leave the safe area. */
const MOST_OUTSIDE = 0.15

interface Window {
  readonly from: number
  /** Not included. */
  readonly to: number
}

/** Whatever the viewer is told to look at must be uncovered, large enough and inside the safe area. */
export class SubjectCheck implements ShotCheck {
  constructor(private readonly safeArea: Rectangle) {}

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
        ...hiddenFinding(name, survey.hidden[moment.on] ?? [], window),
        ...smallFinding(name, boxes),
        ...this.outsideFinding(name, boxes),
      ]
    })
  }

  private outsideFinding(name: string, boxes: readonly (Edges | null)[]): Finding[] {
    const shares = boxes.map((box) => (box ? 1 - ScreenBox.fromEdges(box).shareInside(this.safeArea) : 1))
    const worst = Math.max(0, ...shares)
    if (worst <= MOST_OUTSIDE) return []
    const text = `${name} has ${Math.round(worst * 100)}% outside the safe area while it is the subject`
    return [{ check: 'subject-outside', text }]
  }
}

/** The frames a subject holds the eye, once the eye has arrived. Never empty, so nothing escapes the checks. */
function heldWindow({ frame, length }: AttentionMoment, nextFrame: number, duration: number): Window {
  const from = Math.min(frame + length, duration - 1)
  return { from, to: Math.max(from + 1, nextFrame) }
}

function hiddenFinding(name: string, samples: Survey['hidden'][string], { from, to }: Window): Finding[] {
  const inside = samples.filter(([frame]) => frame >= from && frame < to)
  const latest = samples.findLast(([frame]) => frame < to)
  const judged = inside.length === 0 && latest ? [latest] : inside
  const worst = Math.max(0, ...judged.map(([, share]) => share))
  if (worst <= MOST_HIDDEN) return []
  return [{ check: 'subject-hidden', text: `${name} is ${Math.round(worst * 100)}% hidden while it is the subject` }]
}

function smallFinding(name: string, boxes: readonly (Edges | null)[]): Finding[] {
  const smallest = Math.min(Infinity, ...boxes.map((box) => (box ? ScreenBox.fromEdges(box).longestSide : 0)))
  if (smallest >= SMALLEST_PX) return []
  return [{ check: 'subject-small', text: `${name} shrinks to ${Math.round(smallest)} px while it is the subject` }]
}
