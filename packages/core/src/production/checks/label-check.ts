import { type LabelBox, layOutLabels } from '../labels'
import { captionArea, type Profile } from '../profile'
import { ScreenBox } from '../rectangle'
import type { CutShot, PlacedLabel } from '../scene-plan'
import type { Survey } from '../survey'
import type { Finding, ShotCheck } from './shot-check'

const SMALLEST_GAP_PX = 14
/** How much of a label may lie over the subject. */
const MOST_COVERING = 0.1

/** A label must be readable, and must not sit on the subject, the captions or another label. */
export class LabelCheck implements ShotCheck {
  constructor(private readonly profile: Profile) {}

  examine(shot: CutShot, survey: Survey): Finding[] {
    const boxes = layOutLabels(shot, survey, this.profile)
    return [
      ...missingLabels(shot, boxes),
      ...boxes.flatMap((box) => this.examineAlone(box, shot, survey)),
      ...crowdedPairs(shot, boxes),
    ]
  }

  private examineAlone(label: LabelBox, shot: CutShot, survey: Survey): Finding[] {
    const name = nameOf(shot, label.label)
    const box = new ScreenBox(label)
    const findings: Finding[] = []
    if (box.shareInside(this.profile.frame.safeArea) < 1) {
      findings.push({ check: 'label-outside', text: `${name} leaves the safe area` })
    }
    if (box.touches(captionArea(this.profile), SMALLEST_GAP_PX)) {
      findings.push({ check: 'label-crowded', text: `${name} runs into the captions` })
    }
    if (mostCovered(label, shot, survey) > MOST_COVERING) {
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

function crowdedPairs(shot: CutShot, boxes: readonly LabelBox[]): Finding[] {
  return boxes.flatMap((box, index) =>
    boxes
      .slice(index + 1)
      .filter((other) => showTogether(box.label, other.label) && new ScreenBox(box).touches(other, SMALLEST_GAP_PX))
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
