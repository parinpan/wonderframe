import { type LabelBox, layOutLabels } from '../labels'
import { ScreenBox } from '../rectangle'
import type { CutShot, PlacedLabel } from '../scene-plan'
import { captionArea, type Style } from '../style'
import type { Survey } from '../survey'
import type { Finding, ShotCheck } from './shot-check'

/** A label must be readable, and must not sit on the subject, the captions or another label. */
export class LabelCheck implements ShotCheck {
  constructor(private readonly style: Style) {}

  examine(shot: CutShot, survey: Survey): Finding[] {
    const boxes = layOutLabels(shot, survey, this.style)
    return [
      ...missingLabels(shot, boxes),
      ...boxes.flatMap((box) => this.examineAlone(box, shot, survey)),
      ...crowdedPairs(shot, boxes, this.style.standards.smallestGapPx),
    ]
  }

  private examineAlone(label: LabelBox, shot: CutShot, survey: Survey): Finding[] {
    const { format, standards } = this.style
    const name = nameOf(shot, label.label)
    const box = new ScreenBox(label)
    const findings: Finding[] = []
    if (box.shareInside(format.safeArea) < 1) {
      findings.push({ check: 'label-outside', text: `${name} leaves the safe area` })
    }
    if (box.touches(captionArea(this.style), standards.smallestGapPx)) {
      findings.push({ check: 'label-crowded', text: `${name} runs into the captions` })
    }
    if (mostCovered(label, shot, survey) > standards.mostCovering) {
      findings.push({ check: 'label-covers', text: `${name} covers what it explains` })
    }
    return findings
  }
}

/** The most this label ever overlaps whatever the camera is on, over the whole time it shows. */
function mostCovered(label: LabelBox, { scene }: CutShot, survey: Survey): number {
  const box = new ScreenBox(label)
  let most = 0
  for (let frame = label.label.startFrame; frame < label.label.endFrame; frame += 1) {
    const view = scene.camera.findLast((move) => move.frame <= frame)
    const subject = survey.anchors[view?.on ?? '']?.[frame]
    if (subject) most = Math.max(most, box.shareInside(ScreenBox.fromEdges(subject)))
  }
  return most
}

function missingLabels(shot: CutShot, boxes: readonly LabelBox[]): Finding[] {
  const drawn = new Set(boxes.map(({ label }) => label))
  return shot.labels
    .filter((label) => !drawn.has(label))
    .map((label) => ({ check: 'label-missing', text: `${nameOf(shot, label)} points at something behind the camera` }))
}

function crowdedPairs(shot: CutShot, boxes: readonly LabelBox[], gap: number): Finding[] {
  return boxes.flatMap((box, index) =>
    boxes
      .slice(index + 1)
      .filter((other) => showTogether(box.label, other.label) && new ScreenBox(box).touches(other, gap))
      .map((other) => ({
        check: 'label-crowded',
        text: `${nameOf(shot, box.label)} runs into "${other.label.text}"`,
      })),
  )
}

function showTogether(one: PlacedLabel, other: PlacedLabel): boolean {
  return one.startFrame < other.endFrame && other.startFrame < one.endFrame
}

function nameOf({ scene }: CutShot, { text }: PlacedLabel): string {
  return `${scene.id}: the label "${text}"`
}
