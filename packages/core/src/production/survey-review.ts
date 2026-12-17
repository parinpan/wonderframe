import { LabelCheck } from './checks/label-check'
import type { Finding, ShotCheck } from './checks/shot-check'
import { StillnessCheck } from './checks/stillness-check'
import { SubjectCheck } from './checks/subject-check'
import type { Profile } from './profile'
import type { CutShot } from './scene-plan'
import type { Survey } from './survey'

export interface ShotReview {
  readonly problems: readonly Finding[]
  /** Findings the shot allows, each with its reason. */
  readonly notes: readonly string[]
}

/** Judges a shot by what the camera will see. To add a check, write a `ShotCheck` and list it here. */
export class SurveyReview {
  private readonly checks: readonly ShotCheck[]

  constructor(profile: Profile) {
    this.checks = [
      new SubjectCheck(profile.frame.safeArea),
      new LabelCheck(profile),
      new StillnessCheck(profile.pacing.longestStillSeconds),
    ]
  }

  examine(shot: CutShot, survey: Survey): ShotReview {
    const findings = this.checks.flatMap((check) => check.examine(shot, survey))
    const reasons = new Map(shot.allow.map(({ check, because }) => [check, because]))
    const allowed = findings.filter(({ check }) => reasons.has(check))
    return {
      problems: findings.filter(({ check }) => !reasons.has(check)),
      notes: allowed.map(({ check, text }) => `${text} (allowed: ${reasons.get(check)})`),
    }
  }
}
