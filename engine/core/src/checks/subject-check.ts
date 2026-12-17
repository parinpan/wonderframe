import type { CutShot, Focus, LayerPlan, Track } from '../cut'
import { type Edges, ScreenBox } from '../rectangle'
import { isSeenThroughPicture, type Sight, shareShown } from '../sight'
import { type Style, wholePicture } from '../style'
import type { Finding, ShotCheck } from './shot-check'

interface Window {
  readonly from: number
  /** Not included. */
  readonly to: number
}

/** Whatever the viewer is told to look at must be uncovered, large enough and inside the safe area. */
export class SubjectCheck implements ShotCheck {
  constructor(private readonly style: Pick<Style, 'format' | 'pacing' | 'standards'>) {}

  examine(shot: CutShot, sight: Sight): Finding[] {
    const { id, durationInFrames, layers } = shot
    const tail = Math.ceil(this.style.pacing.tailSeconds * this.style.format.fps)
    return layers.flatMap(({ content: { subjects = [] }, opacity }, layer) =>
      subjects.flatMap((focus, index) => {
        const next = subjects[index + 1]?.frame ?? durationInFrames
        const held = heldWindow(focus, Math.min(next, nextElsewhere(layers, layer, focus)), durationInFrames)
        // What a layer opens on is nobody's subject until the layer is there.
        if (focus.frame === 0 && isYetToCome(held, opacity)) return []
        const window = whileThere(held, opacity, tail)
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

function maskedFinding(name: string, { layers }: CutShot, layer: number): Finding[] {
  if (!isSeenThroughPicture(layers[layer])) return []
  return [{ check: 'subject-masked', text: `${name} is seen through a picture, so look whether it can be seen` }]
}

/** The frames a subject holds the eye, once the eye has arrived. Never empty, so nothing escapes the checks. */
function heldWindow({ frame, length }: Focus, nextFrame: number, duration: number): Window {
  const from = Math.min(frame + length, duration - 1)
  return { from, to: Math.max(from + 1, nextFrame) }
}

/** When the viewer is next sent to another layer, which frees this one. */
function nextElsewhere(layers: readonly LayerPlan[], own: number, { frame }: Focus): number {
  const others = layers.flatMap(({ content: { subjects = [] } }, index) => (index === own ? [] : subjects))
  return Math.min(Infinity, ...others.map((other) => other.frame).filter((other) => other > frame))
}

function isYetToCome({ to }: Window, opacity: Track): boolean {
  return opacity.findIndex((share) => share > 0) >= to
}

/**
 * Less the time its layer takes to appear, and to fade as the subject is left. A layer that has gone may stay gone for
 * as long as any shot rests at its end. Never empty.
 */
function whileThere({ from, to }: Window, opacity: Track, tail: number): Window {
  const at = (frame: number) => opacity[frame] ?? 0
  let start = opacity.findIndex((share) => share > 0)
  if (start < 0) return { from, to }
  while (at(start + 1) > at(start)) start += 1
  const first = Math.min(Math.max(from, start), to - 1)
  let last = to
  while (last > first + 1 && at(last - 1) === 0) last -= 1
  if (to - last > tail) return { from: first, to }
  while (last > first + 1 && at(last - 1) < at(last - 2)) last -= 1
  return { from: first, to: last }
}
