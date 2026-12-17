import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PhaseTimes } from '@wonderframe/renderer-blender'
import { z } from 'zod'

export interface Measurement extends PhaseTimes {
  readonly shot: string
  readonly quality: 'draft' | 'final'
}

const BaselineSchema = z.record(z.string(), z.object({ seconds: z.number(), peakMemoryGb: z.number(), because: z.string(), accepted: z.string() }))

/** Two back-to-back runs on the M4 Pro differed by up to this much. Beyond it, something changed. */
const TOLERANCE = 0.15

/** Remembers how fast each shot was, and objects when it gets slower. */
export class Benchmark {
  constructor(private readonly folder: string) {}

  async compare(production: string, measured: readonly Measurement[]): Promise<string[]> {
    await mkdir(this.folder, { recursive: true })
    await appendFile(join(this.folder, 'history.jsonl'), `${JSON.stringify({ production, when: new Date().toISOString(), measured })}\n`)
    const baseline = await this.baseline()
    return measured.flatMap(({ shot, quality, frame, peakMemoryGb }) => {
      const name = `${production}/${shot}/${quality}`
      const before = baseline[name]
      if (!before) return [`${name} has no baseline yet`]
      const slower = frame / before.seconds - 1
      const heavier = peakMemoryGb / before.peakMemoryGb - 1
      return [
        ...(slower > TOLERANCE ? [`${name} is ${Math.round(slower * 100)}% slower: ${frame} s against ${before.seconds} s`] : []),
        ...(heavier > TOLERANCE ? [`${name} uses ${Math.round(heavier * 100)}% more memory`] : []),
      ]
    })
  }

  /** A new baseline always says why it was accepted. */
  async accept(production: string, measured: readonly Measurement[], because: string): Promise<void> {
    const baseline = await this.baseline()
    for (const { shot, quality, frame, peakMemoryGb } of measured) {
      baseline[`${production}/${shot}/${quality}`] = { seconds: frame, peakMemoryGb, because, accepted: new Date().toISOString().slice(0, 10) }
    }
    await writeFile(join(this.folder, 'baseline.json'), `${JSON.stringify(baseline, null, 2)}\n`)
  }

  private async baseline(): Promise<z.infer<typeof BaselineSchema>> {
    const text = await readFile(join(this.folder, 'baseline.json'), 'utf8').catch(() => '{}')
    return BaselineSchema.parse(JSON.parse(text))
  }
}
