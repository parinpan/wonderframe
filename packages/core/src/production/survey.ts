import { z } from 'zod'
import type { CutShot } from './compiler'
import { layOutLabels } from './labels'
import type { Profile, Rectangle } from './profile'

const BoxSchema = z.tuple([z.number(), z.number(), z.number(), z.number()])

export const SurveySchema = z.object({
  shot: z.string(),
  /** Per anchor, its pixels on every frame: left, top, right, bottom. Null when behind the camera. */
  anchors: z.record(z.string(), z.array(BoxSchema.nullable())),
  /** Per anchor, the share of it that something else covers, on sampled frames. */
  hidden: z.record(z.string(), z.array(z.tuple([z.number(), z.number()]))),
  calibration: z.array(z.object({ frame: z.number(), anchor: z.string(), rays: z.number(), pixels: z.number() })).optional(),
  seconds: z.number(),
})
export type Survey = z.infer<typeof SurveySchema>

export interface Finding {
  readonly check: string
  readonly text: string
}

const LIMITS = {
  /** A subject more covered than this is not being shown. */
  hiddenShare: 0.4,
  /** Longest side, in pixels of a 1080-wide frame: about 3 mm on a phone. */
  smallestPx: 90,
  /** How much of a subject may leave the safe area. */
  outsideShare: 0.15,
  labelGapPx: 14,
  /** How much of a label may lie over the subject. */
  coveringShare: 0.1,
}

/** Judges a shot by what the camera will see. Allowed findings are kept, with their reason, as notes. */
export class SurveyReview {
  constructor(private readonly profile: Profile) {}

  examine(shot: CutShot, survey: Survey): { problems: Finding[]; notes: string[] } {
    const found = [...this.subjects(shot, survey), ...this.labels(shot, survey), ...this.stillness(shot)]
    const reasons = new Map(shot.allow.map(({ check, because }) => [check, because]))
    return {
      problems: found.filter(({ check }) => !reasons.has(check)),
      notes: found.flatMap(({ check, text }) => (reasons.has(check) ? [`${text} (allowed: ${reasons.get(check)})`] : [])),
    }
  }

  private subjects(shot: CutShot, survey: Survey): Finding[] {
    const { safeArea } = this.profile.frame
    const { attention, durationInFrames, id } = shot.scene
    return attention.flatMap((moment, index) => {
      const from = moment.frame + moment.length
      const to = attention[index + 1]?.frame ?? durationInFrames
      const findings: Finding[] = []
      const boxes = (survey.anchors[moment.on] ?? []).slice(from, to)
      const covered = (survey.hidden[moment.on] ?? []).filter(([frame]) => frame >= from && frame < to).map(([, share]) => share)
      const worst = Math.max(0, ...covered)
      if (worst > LIMITS.hiddenShare) findings.push({ check: 'subject-hidden', text: `${id}: "${moment.on}" is ${Math.round(worst * 100)}% hidden while it is the subject` })
      const sizes = boxes.map((box) => (box ? Math.max(box[2] - box[0], box[3] - box[1]) : 0))
      const smallest = Math.min(Infinity, ...sizes)
      if (smallest < LIMITS.smallestPx) findings.push({ check: 'subject-small', text: `${id}: "${moment.on}" shrinks to ${Math.round(smallest)} px while it is the subject` })
      const outside = Math.max(0, ...boxes.map((box) => (box ? 1 - insideShare(box, safeArea) : 1)))
      if (outside > LIMITS.outsideShare) findings.push({ check: 'subject-outside', text: `${id}: ${Math.round(outside * 100)}% of "${moment.on}" leaves the safe area while it is the subject` })
      return findings
    })
  }

  private labels(shot: CutShot, survey: Survey): Finding[] {
    const { frame, type } = this.profile
    const { safeArea } = frame
    const captions: Rectangle = { left: safeArea.left, top: safeArea.top, width: safeArea.width, height: type.captionPx * type.captionLineHeight * type.captionLines }
    const boxes = layOutLabels(shot, survey, this.profile)
    return boxes.flatMap((box, index) => {
      const name = `${shot.scene.id}: the label "${box.label.text}"`
      const findings: Finding[] = []
      if (insideShare(corners(box), safeArea) < 1) findings.push({ check: 'label-outside', text: `${name} leaves the safe area` })
      const subject = survey.anchors[shot.scene.camera.at(-1)?.on ?? '']?.[Math.min(box.label.startFrame, shot.scene.durationInFrames - 1)]
      if (subject && insideShare(corners(box), { left: subject[0], top: subject[1], width: subject[2] - subject[0], height: subject[3] - subject[1] }) > LIMITS.coveringShare) {
        findings.push({ check: 'label-covers', text: `${name} covers what it explains` })
      }
      if (touch(box, captions)) findings.push({ check: 'label-crowded', text: `${name} runs into the captions` })
      for (const other of boxes.slice(index + 1)) {
        const together = box.label.startFrame < other.label.endFrame && other.label.startFrame < box.label.endFrame
        if (together && touch(box, other)) findings.push({ check: 'label-crowded', text: `${name} runs into "${other.label.text}"` })
      }
      return findings
    })
  }

  private stillness(shot: CutShot): Finding[] {
    const { durationInFrames, fps, id } = shot.scene
    let quietSince = 0
    let longest = 0
    for (const [start, end] of [...shot.activity].sort(([a], [b]) => a - b)) {
      longest = Math.max(longest, start - quietSince)
      quietSince = Math.max(quietSince, end)
    }
    longest = Math.max(longest, durationInFrames - quietSince)
    const limit = this.profile.pacing.longestStillSeconds
    return longest / fps > limit ? [{ check: 'stillness', text: `${id}: nothing happens for ${(longest / fps).toFixed(1)} s; the limit is ${limit} s` }] : []
  }
}

function corners({ left, top, width, height }: Rectangle): [number, number, number, number] {
  return [left, top, left + width, top + height]
}

function insideShare([left, top, right, bottom]: readonly [number, number, number, number], area: Rectangle): number {
  const across = Math.min(right, area.left + area.width) - Math.max(left, area.left)
  const down = Math.min(bottom, area.top + area.height) - Math.max(top, area.top)
  return (Math.max(0, across) * Math.max(0, down)) / Math.max(1, (right - left) * (bottom - top))
}

function touch(a: Rectangle, b: Rectangle): boolean {
  const gap = LIMITS.labelGapPx
  return a.left < b.left + b.width + gap && b.left < a.left + a.width + gap && a.top < b.top + b.height + gap && b.top < a.top + a.height + gap
}
