import { join } from 'node:path'
import { workspace } from '../workspace'
import { Benchmark } from './benchmark'
import { ProductionFolder } from './production-folder'
import type { ProductionStudio } from './production-studio'

export interface CommandRequest {
  readonly studio: ProductionStudio
  /** Everything typed after the command's name. */
  readonly targets: readonly string[]
  readonly options: {
    readonly frames?: string | undefined
    readonly accept?: string | undefined
    readonly calibrate: boolean
    readonly refresh: boolean
  }
}

interface Command {
  readonly usage: string
  readonly summary: string
  run(request: CommandRequest): Promise<void>
}

/** Everything `wf` can do with a production. To add a command, add it here; the usage text follows. */
export const PRODUCTION_COMMANDS: Readonly<Record<string, Command>> = {
  resources: {
    usage: '[terms] | --refresh',
    summary: 'find what the library has; rebuild its catalogue and types',
    async run({ studio, targets, options }) {
      if (options.refresh) await studio.refreshLibrary()
      for (const { id, version, status, summary, anchors, drivers } of (await studio.catalogue()).search(targets)) {
        console.log(`${id}@${version} [${status}]\n  ${summary}`)
        console.log(`  anchors: ${Object.keys(anchors).join(', ')}`)
        console.log(`  controls: ${Object.keys(drivers).join(', ') || 'none'}`)
      }
    },
  },
  survey: {
    usage: '<production> [--calibrate]',
    summary: 'compile, then check every shot through the camera, without rendering',
    async run({ studio, targets, options }) {
      const { cut, surveys } = await studio.survey(folderFrom(targets), { isCalibrated: options.calibrate })
      const seconds = (cut.durationInFrames / cut.fps).toFixed(1)
      const slowest = Math.max(...surveys.map((survey) => survey.seconds))
      console.log(`${cut.shots.length} shots, ${seconds} s, all clear; slowest survey ${slowest} s`)
    },
  },
  board: {
    usage: '<production>',
    summary: 'storyboard from the same declaration',
    async run({ studio, targets }) {
      console.log(await studio.storyboard(folderFrom(targets)))
    },
  },
  draft: {
    usage: '<production>',
    summary: 'low-sample film with captions and labels',
    async run({ studio, targets }) {
      console.log(await studio.film(folderFrom(targets), 'draft'))
    },
  },
  final: {
    usage: '<production>',
    summary: 'full-quality film',
    async run({ studio, targets }) {
      console.log(await studio.film(folderFrom(targets), 'final'))
    },
  },
  frames: {
    usage: '<production> --frames=10,200',
    summary: 'full-quality stills',
    async run({ studio, targets, options }) {
      if (!options.frames) throw new Error('say which: --frames=10,200')
      const files = await studio.stills(folderFrom(targets), options.frames.split(',').map(Number), 'final')
      console.log(files.join('\n'))
    },
  },
  open: {
    usage: '<production> <shot>',
    summary: 'save a shot as a .blend',
    async run({ studio, targets }) {
      const [, shot = ''] = targets
      console.log(await studio.open(folderFrom(targets), shot))
    },
  },
  bench: {
    usage: '<production> [--accept="why"]',
    summary: 'time every phase; fail if slower than the accepted baseline',
    async run({ studio, targets, options }) {
      const folder = folderFrom(targets)
      const benchmark = new Benchmark(join(workspace.root, 'benchmarks'))
      const measured = [...(await studio.measure(folder, 'draft')), ...(await studio.measure(folder, 'final'))]
      console.table(measured)
      await benchmark.record(folder.id, measured)
      if (options.accept) return benchmark.accept(folder.id, measured, options.accept)
      const problems = await benchmark.compare(folder.id, measured)
      if (problems.length === 0) return
      throw new Error(`worse than the baseline:\n  ${problems.join('\n  ')}\nif that is right, --accept="why"`)
    },
  },
}

const USAGE_COLUMN = 44

export function productionUsage(): string {
  return Object.entries(PRODUCTION_COMMANDS)
    .map(([name, { usage, summary }]) => `${`wf ${name} ${usage}`.padEnd(USAGE_COLUMN)} ${summary}`)
    .join('\n')
}

function folderFrom([id]: readonly string[]): ProductionFolder {
  if (!id) throw new Error(`name a production:\n${productionUsage()}`)
  return new ProductionFolder(id)
}
