import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

/** A module in the Python `engine` package with a `main(job, started)`. */
export type EngineCommand = 'plates' | 'survey' | 'places' | 'catalogue' | 'measure' | 'endurance'

/** How our Python marks a line meant for people. */
const PROGRESS_MARK = 'WF '
const LINES_KEPT_FOR_ERRORS = 25
/** `ValueError: no such thing`, as Python ends what it has to say. */
const RAISED = /^\s*(\w+\.)*(\w+Error|\w*Exception|SystemExit): /
const HEADLESS = ['--background', '--factory-startup', '--quiet', '--python-exit-code', '1', '--python']

/** All that Blender is told of the surroundings. Others, such as a colour configuration, would change a picture unseen. */
const ENVIRONMENT = ['PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'SystemRoot']

/** Starts headless Blender, one job at a time, and turns its failures into errors that say why. */
export class BlenderProcess {
  private knownVersion: Promise<string> | undefined

  constructor(
    private readonly blenderPath: string,
    readonly entryPoint: string,
  ) {}

  /** Everything Blender says about its build, since two builds may share a version number. */
  version(): Promise<string> {
    this.knownVersion ??= this.askVersion()
    return this.knownVersion
  }

  /** `entryPoint` may be a private copy of the usual one. */
  run(command: EngineCommand, details: object, entryPoint = this.entryPoint, stop?: AbortSignal): Promise<void> {
    return inEmptyFolder(async (folder) => {
      const job = join(folder, 'job.json')
      await writeFile(job, JSON.stringify({ command, ...details }))
      const say = (line: string) => {
        if (line.startsWith(PROGRESS_MARK)) console.log(line.slice(PROGRESS_MARK.length))
      }
      await this.start([...HEADLESS, entryPoint, '--', job], join(folder, 'settings'), say, stop)
    })
  }

  private askVersion(): Promise<string> {
    return inEmptyFolder(async (folder) => (await this.start(['--version'], folder)).join('\n'))
  }

  /** Resolves with everything Blender said, line by line. */
  private start(
    args: readonly string[],
    settingsFolder: string,
    onLine: (line: string) => void = () => {},
    stop?: AbortSignal,
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      stop?.throwIfAborted()
      const child = spawn(this.blenderPath, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: surroundings(settingsFolder),
      })
      const kill = () => child.kill()
      stop?.addEventListener('abort', kill)
      process.once('exit', kill)
      const said: string[] = []
      for (const stream of [child.stdout, child.stderr]) {
        createInterface({ input: stream }).on('line', (line) => {
          said.push(line)
          onLine(line)
        })
      }
      child.once('error', ({ message }) =>
        reject(new Error(`Blender did not start (${message}); if it is somewhere else, set BLENDER_PATH`)),
      )
      child.once('close', (code) => {
        stop?.removeEventListener('abort', kill)
        process.off('exit', kill)
        if (code === 0) resolve(said)
        else if (stop?.aborted) reject(stop.reason)
        else reject(new Error(`Blender stopped with code ${code}: ${reasonIn(said)}`))
      })
    })
  }
}

/** Python's own last word comes first, for whoever reads only one line. */
function reasonIn(said: readonly string[]): string {
  const raised = said.findLast((line) => RAISED.test(line)) ?? ''
  return [raised.trim(), ...said.slice(-LINES_KEPT_FOR_ERRORS)].join('\n')
}

/** The person's own Blender settings and add-ons are replaced by an empty folder: a film may not depend on them. */
function surroundings(settingsFolder: string): NodeJS.ProcessEnv {
  const known = Object.entries(process.env).filter(([name]) => ENVIRONMENT.includes(name))
  return { ...Object.fromEntries(known), BLENDER_USER_RESOURCES: settingsFolder }
}

async function inEmptyFolder<Result>(work: (folder: string) => Promise<Result>): Promise<Result> {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
  try {
    return await work(folder)
  } finally {
    await rm(folder, { recursive: true })
  }
}
