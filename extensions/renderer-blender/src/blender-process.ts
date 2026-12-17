import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

/** A module in the Python `engine` package with a `main(job, started)`. */
export type EngineCommand = 'plates' | 'survey' | 'catalogue' | 'measure' | 'endurance'

/** How our Python marks a line meant for people. */
const PROGRESS_MARK = 'WF '
const LINES_KEPT_FOR_ERRORS = 25
const HEADLESS = ['--background', '--factory-startup', '--quiet', '--python-exit-code', '1', '--python']

/** Starts headless Blender, one job at a time, and turns its failures into errors that say why. */
export class BlenderProcess {
  private knownVersion: Promise<string> | undefined

  constructor(
    private readonly blenderPath: string,
    readonly entryPoint: string,
  ) {}

  version(): Promise<string> {
    this.knownVersion ??= this.askVersion()
    return this.knownVersion
  }

  /** `entryPoint` may be a private copy of the usual one. */
  async run(command: EngineCommand, details: object, entryPoint = this.entryPoint): Promise<void> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    const job = join(folder, 'job.json')
    try {
      await writeFile(job, JSON.stringify({ command, ...details }))
      await this.start([...HEADLESS, entryPoint, '--', job], (line) => {
        if (line.startsWith(PROGRESS_MARK)) console.log(line.slice(PROGRESS_MARK.length))
      })
    } finally {
      await rm(folder, { recursive: true })
    }
  }

  private async askVersion(): Promise<string> {
    const [version = ''] = await this.start(['--version'])
    return version
  }

  /** Resolves with everything Blender said, line by line. */
  private start(args: readonly string[], onLine: (line: string) => void = () => {}): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.blenderPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
      const said: string[] = []
      for (const stream of [child.stdout, child.stderr]) {
        createInterface({ input: stream }).on('line', (line) => {
          said.push(line)
          onLine(line)
        })
      }
      child.once('error', reject)
      child.once('close', (code) => {
        if (code === 0) resolve(said)
        else reject(new Error(`Blender stopped with code ${code}:\n${said.slice(-LINES_KEPT_FOR_ERRORS).join('\n')}`))
      })
    })
  }
}
