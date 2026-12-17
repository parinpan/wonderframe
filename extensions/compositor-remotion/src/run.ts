import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

const PACKAGE = resolve(import.meta.dirname, '..')
/** Started directly, because a process between it and us would not pass on that it has to stop. */
const CLI = join(dirname(createRequire(import.meta.url).resolve('@remotion/cli/package.json')), 'remotion-cli.js')
/** Otherwise Remotion sees that one is open, perhaps of another film, and opens that instead. */
const OWN_STUDIO = '--force-new'

export type RemotionCommand = 'render' | 'still' | 'studio'

/** What Remotion is started with. */
export interface StagedFiles {
  readonly entry: string
  readonly propsFile: string
  /** The folder that holds every file the film plays. */
  readonly served: string
}

export async function remotion(
  command: RemotionCommand,
  { entry, propsFile, served }: StagedFiles,
  details: readonly string[],
): Promise<void> {
  const given = [`--props=${propsFile}`, `--public-dir=${served}`, '--log=error']
  if (command === 'studio') given.push(OWN_STUDIO)
  const end = await run(process.execPath, [CLI, command, entry, ...details, ...given])
  // A studio runs until a person stops it.
  const isDone = end.code === 0 || (command === 'studio' && end.signal !== null)
  if (!isDone) throw new Error(`remotion ${command} ended with ${end.signal ?? `code ${end.code}`}`)
}

interface End {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
}

/** Runs a program until it ends, passing its output through. It never outlives us. */
export function run(command: string, args: readonly string[]): Promise<End> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: PACKAGE, stdio: 'inherit' })
    const end = () => child.kill()
    process.once('exit', end)
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      process.off('exit', end)
      resolve({ code, signal })
    })
  })
}
