import type { Finding, ShotCheck } from './checks/shot-check'
import { StillnessCheck } from './checks/stillness-check'
import { SubjectCheck } from './checks/subject-check'
import { WordsCheck } from './checks/words-check'
import type { CutShot } from './cut'
import type { Sight } from './sight'
import type { Style } from './style'

export interface ShotReview {
  readonly problems: readonly Finding[]
  /** Findings the shot allows, each with its reason. */
  readonly notes: readonly string[]
}

/** Judges a shot by what the camera will see. To add a check, write a `ShotCheck` and list it here. */
export class SurveyReview {
  private readonly checks: readonly ShotCheck[]

  constructor(style: Style) {
    this.checks = [
      new SubjectCheck(style),
      new WordsCheck(style),
      new StillnessCheck(style.standards.longestStillSeconds),
    ]
  }

  examine(shot: CutShot, sight: Sight): ShotReview {
    const findings = this.checks.flatMap((check) => check.examine(shot, sight))
    const reasons = new Map(shot.allow.map(({ check, because }) => [check, because]))
    const allowed = findings.filter(({ check }) => reasons.has(check))
    return {
      problems: findings.filter(({ check }) => !reasons.has(check)),
      notes: allowed.map(({ check, text }) => `${text} (allowed: ${reasons.get(check)})`),
    }
  }
}
