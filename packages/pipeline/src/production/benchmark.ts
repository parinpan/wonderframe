import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PhaseTimes } from '@wonderframe/renderer-blender'
import { z } from 'zod'

export interface Measurement extends PhaseTimes {
  readonly shot: string
  readonly quality: 'draft' | 'final'
}

const BaselineSchema = z.record(
  z.string(),
  z.strictObject({ seconds: z.number(), peakMemoryGb: z.number(), because: z.string(), accepted: z.iso.date() }),
)
type Baseline = z.infer<typeof BaselineSchema>

/** Unchanged code repeats its frame time within about 5% on the M4 Pro. Beyond this, something changed. */
const SLOWER = 1.15
/** Peak memory is far less steady: unchanged code has measured 1.73 and 2.26 GB for the same shot. */
const HEAVIER = 1.5

/** Remembers how fast each shot was, and objects when it gets slower. */
export class Benchmark {
  private readonly historyFile: string
  private readonly baselineFile: string

  constructor(private readonly folder: string) {
    this.historyFile = join(folder, 'history.jsonl')
    this.baselineFile = join(folder, 'baseline.json')
  }

  async record(production: string, measured: readonly Measurement[]): Promise<void> {
    await mkdir(this.folder, { recursive: true })
    const entry = { production, when: new Date().toISOString(), measured }
    await appendFile(this.historyFile, `${JSON.stringify(entry)}\n`)
  }

  /** What has become worse since the accepted baseline. */
  async compare(production: string, measured: readonly Measurement[]): Promise<string[]> {
    const baseline = await this.baseline()
    return measured.flatMap((now) => {
      const name = nameOf(production, now)
      const before = baseline[name]
      if (!before) return [`${name} has no baseline yet`]
      const problems: string[] = []
      if (now.frame > before.seconds * SLOWER) problems.push(`${name}: ${now.frame} s a frame, was ${before.seconds} s`)
      if (now.peakMemoryGb > before.peakMemoryGb * HEAVIER) {
        problems.push(`${name}: ${now.peakMemoryGb} GB at its peak, was ${before.peakMemoryGb} GB`)
      }
      return problems
    })
  }

  /** A new baseline always says why it was accepted. */
  async accept(production: string, measured: readonly Measurement[], because: string): Promise<void> {
    const accepted = new Date().toISOString().slice(0, 'yyyy-mm-dd'.length)
    const baseline = await this.baseline()
    for (const now of measured) {
      baseline[nameOf(production, now)] = { seconds: now.frame, peakMemoryGb: now.peakMemoryGb, because, accepted }
    }
    await writeFile(this.baselineFile, `${JSON.stringify(baseline, null, 2)}\n`)
  }

  private async baseline(): Promise<Baseline> {
    const text = await readFile(this.baselineFile, 'utf8').catch(() => '{}')
    return BaselineSchema.parse(JSON.parse(text))
  }
}

function nameOf(production: string, { shot, quality }: Measurement): string {
  return `${production}/${shot}/${quality}`
}
