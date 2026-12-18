import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Endurance, FrameCost } from '@wonderframe/core'
import { z } from 'zod'

export interface Measurement {
  readonly shot: string
  readonly quality: 'draft' | 'final'
  readonly cost: FrameCost
}

export interface LongRun {
  readonly shot: string
  readonly quality: 'draft' | 'final'
  readonly endurance: Endurance
}

const BaselineSchema = z.record(
  z.string(),
  z.strictObject({ seconds: z.number(), peakMemoryGb: z.number(), because: z.string(), accepted: z.iso.date() }),
)
type Baseline = z.infer<typeof BaselineSchema>

/** Unchanged code repeats its frame time within about 5%. Beyond this, something changed. */
const SLOWER = 1.15
/** Peak memory is far less steady: unchanged code has measured 1.73 and 2.26 GB for the same shot. */
const HEAVIER = 1.5
/** Why a baseline that nobody asked to change became tighter. */
const TIGHTER = 'It became clearly faster or lighter, so its limit is tighter now.'

/** Remembers how fast each shot of one project was, in one look, and objects when it gets slower. */
export class Benchmark {
  private readonly historyFile: string
  private readonly baselineFile: string

  constructor(
    private readonly folder: string,
    private readonly profile: string,
  ) {
    this.historyFile = join(folder, 'history.jsonl')
    this.baselineFile = join(folder, 'baseline.json')
  }

  async record(measured: readonly (Measurement | LongRun)[]): Promise<void> {
    await mkdir(this.folder, { recursive: true })
    const entry = { profile: this.profile, when: new Date().toISOString(), measured }
    await appendFile(this.historyFile, `${JSON.stringify(entry)}\n`)
  }

  /** What has become worse since the accepted baseline. */
  async compare(measured: readonly Measurement[]): Promise<string[]> {
    const baseline = await this.baseline()
    return measured.flatMap((now) => this.worse(now, baseline))
  }

  /**
   * A new baseline always says why it was accepted, and the reason given is only for the shots that were worse or had
   * none. A shot that became clearly faster or lighter gets a tighter baseline too, which says so. The rest keep theirs.
   * Returns the names of the baselines that changed.
   */
  async accept(measured: readonly Measurement[], because: string): Promise<string[]> {
    const accepted = new Date().toISOString().slice(0, 'yyyy-mm-dd'.length)
    const baseline = await this.baseline()
    const changed: string[] = []
    for (const now of measured) {
      const name = this.nameOf(now)
      const isWorse = this.worse(now, baseline).length > 0
      if (!isWorse && !this.better(now, baseline)) continue
      const why = isWorse ? because : TIGHTER
      const { frame: seconds, peakMemoryGb } = now.cost
      baseline[name] = { seconds, peakMemoryGb, because: why, accepted }
      changed.push(name)
    }
    await writeFile(this.baselineFile, `${JSON.stringify(baseline, null, 2)}\n`)
    return changed
  }

  /** Clearly faster or lighter than its baseline: beyond the same margins that make a shot worse. */
  private better(now: Measurement, baseline: Baseline): boolean {
    const before = baseline[this.nameOf(now)]
    if (!before) return false
    return now.cost.frame * SLOWER < before.seconds || now.cost.peakMemoryGb * HEAVIER < before.peakMemoryGb
  }

  private async baseline(): Promise<Baseline> {
    const text = await readFile(this.baselineFile, 'utf8').catch(() => '{}')
    return BaselineSchema.parse(JSON.parse(text))
  }

  private worse(now: Measurement, baseline: Baseline): string[] {
    const name = this.nameOf(now)
    const { frame, peakMemoryGb } = now.cost
    const before = baseline[name]
    if (!before) return [`${name} has no baseline yet`]
    const problems: string[] = []
    if (frame > before.seconds * SLOWER) problems.push(`${name}: ${frame} s a frame, was ${before.seconds} s`)
    if (peakMemoryGb > before.peakMemoryGb * HEAVIER) {
      problems.push(`${name}: ${peakMemoryGb} GB at its peak, was ${before.peakMemoryGb} GB`)
    }
    return problems
  }

  private nameOf({ shot, quality }: Measurement): string {
    return `${this.profile}/${shot}/${quality}`
  }
}
