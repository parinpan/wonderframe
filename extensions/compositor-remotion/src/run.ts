import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const PACKAGE = resolve(import.meta.dirname, '..')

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
  const end = await run('npx', ['remotion', command, entry, ...details, ...given])
  // A studio runs until a person stops it.
  const isDone = end.code === 0 || (command === 'studio' && end.signal !== null)
  if (!isDone) throw new Error(`remotion ${command} ended with ${end.signal ?? `code ${end.code}`}`)
}

interface End {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
}

/** Runs a program until it ends, passing its output through. */
function run(command: string, args: readonly string[]): Promise<End> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: PACKAGE, stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code, signal) => resolve({ code, signal }))
  })
}
