import type { CutShot } from '../cut'
import { type LabelBox, layOutLabels, layOutTitles } from '../labels'
import { type Rectangle, ScreenBox } from '../rectangle'
import { isSeenThroughPicture, type Sight, shareSeen } from '../sight'
import { captionArea, type Style, wholePicture } from '../style'
import type { Finding, ShotCheck } from './shot-check'

/** Anything written: where it is, when, and what to call it. */
interface Written {
  readonly box: Rectangle
  readonly name: string
  readonly text: string
  readonly startFrame: number
  readonly endFrame: number
}

/** Words must be readable, and must not sit on what they explain, on the captions or on each other. */
export class WordsCheck implements ShotCheck {
  constructor(private readonly style: Style) {}

  examine(shot: CutShot, sight: Sight): Finding[] {
    const labels = layOutLabels(shot, sight, this.style)
    const written = [
      ...labels.map((box) => ({ box, name: `${shot.id}: the label "${box.label.text}"`, ...box.label })),
      ...layOutTitles(shot, this.style).map((box) => ({
        box,
        name: `${shot.id}: the title "${box.title.text}"`,
        ...box.title,
      })),
    ]
    return [
      ...missingLabels(shot, labels),
      ...written.flatMap((words) => this.examineAlone(words)),
      ...labels.flatMap((label) => this.examineTarget(label, shot, sight)),
      ...crowdedPairs(written, this.style.standards.smallestGapPx),
    ]
  }

  private examineAlone({ box: given, name, startFrame, endFrame }: Written): Finding[] {
    const { format, standards, pacing } = this.style
    const box = new ScreenBox(given)
    const findings: Finding[] = []
    if (box.shareInside(format.safeArea) < 1) {
      findings.push({ check: 'label-outside', text: `${name} leaves the safe area` })
    }
    if (box.touches(captionArea(this.style), standards.smallestGapPx)) {
      findings.push({ check: 'label-crowded', text: `${name} runs into the captions` })
    }
    const seconds = (endFrame - startFrame) / format.fps
    if (seconds < pacing.readingSeconds - 1 / format.fps) {
      const text = `${name} shows for ${seconds.toFixed(1)} s; reading it takes ${pacing.readingSeconds} s`
      findings.push({ check: 'label-brief', text })
    }
    return findings
  }

  private examineTarget(label: LabelBox, shot: CutShot, sight: Sight): Finding[] {
    const { standards, format } = this.style
    const { text, layer: name, startFrame } = label.label
    const findings: Finding[] = []
    if (mostCovered(label, shot, sight) > standards.mostCovering) {
      findings.push({ check: 'label-covers', text: `${shot.id}: the label "${text}" covers what it explains` })
    }
    const layer = shot.layers.findIndex((each) => each.name === name)
    const shown = label.subject.map((box, index) =>
      box ? shareSeen(shot, layer, box, startFrame + index, wholePicture(format)) : 1,
    )
    if (Math.min(1, ...shown) < 1 - standards.mostHidden) {
      findings.push({ check: 'label-missing', text: `${shot.id}: the label "${text}" points at something hidden` })
    }
    if (isSeenThroughPicture(shot.layers[layer])) {
      const doubt = 'points at something seen through a picture, so look whether it can be seen'
      findings.push({ check: 'label-masked', text: `${shot.id}: the label "${text}" ${doubt}` })
    }
    return findings
  }
}

/** The most this label ever overlaps whatever fills the view, over the whole time it shows. */
function mostCovered({ label, ...given }: LabelBox, { layers }: CutShot, sight: Sight): number {
  const box = new ScreenBox(given)
  let most = 0
  for (const { views = [] } of layers.map(({ content }) => content)) {
    for (let frame = label.startFrame; frame < label.endFrame; frame += 1) {
      const view = views.findLast((move) => move.frame <= frame)
      const subject = sight.anchors[view?.on ?? '']?.[frame]
      if (subject) most = Math.max(most, box.shareInside(ScreenBox.fromEdges(subject)))
    }
  }
  return most
}

function missingLabels({ id, labels }: CutShot, boxes: readonly LabelBox[]): Finding[] {
  const drawn = new Set(boxes.map(({ label }) => label))
  return labels
    .filter((label) => !drawn.has(label))
    .map(({ text }) => ({
      check: 'label-missing',
      text: `${id}: the label "${text}" points at something behind the camera`,
    }))
}

function crowdedPairs(written: readonly Written[], gap: number): Finding[] {
  return written.flatMap(({ box, name, ...one }, index) =>
    written
      .slice(index + 1)
      .filter((other) => showTogether(one, other) && new ScreenBox(box).touches(other.box, gap))
      .map(({ text }) => ({ check: 'label-crowded', text: `${name} runs into "${text}"` })),
  )
}

type Shown = Pick<Written, 'startFrame' | 'endFrame'>

function showTogether(one: Shown, other: Shown): boolean {
  return one.startFrame < other.endFrame && other.startFrame < one.endFrame
}
