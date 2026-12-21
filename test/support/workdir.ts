/**
 * The only way a test makes a file, a folder or a repository, or starts a program.
 *
 * On 2026-12-21 a `cd` to a missing folder failed, and the commands after it created repositories in the folder the
 * shell was already in: a real one. So nothing here uses the ambient folder. A command runs only with an explicit,
 * absolute, verified folder inside a root this process made, and any doubt aborts before it starts.
 */
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, sep } from 'node:path'

const MARKER = '.wf-disposable-root'

export class WorkdirError extends Error {}
const refuse = (why: string): never => {
  throw new WorkdirError(why)
}

export interface Root {
  readonly dir: string
  readonly token: string
  readonly dev: number
  readonly ino: number
}

/** The nearest folder at or above `dir` that holds a `.git`, or is itself a bare repository. */
export function enclosingRepository(dir: string): string | undefined {
  for (let at = dir; ; at = dirname(at)) {
    if (existsSync(join(at, '.git'))) return at
    if (['HEAD', 'objects', 'refs'].every((name) => existsSync(join(at, name)))) return at
    if (dirname(at) === at) return undefined
  }
}

const inside = (root: string, target: string) => target === root || target.startsWith(root + sep)
const realOrRefuse = (path: string, what: string): string => {
  try {
    return realpathSync.native(path)
  } catch {
    return refuse(`${what} does not exist: ${path}`)
  }
}

export function makeRoot(label: string, base: string = tmpdir()): Root {
  if (!isAbsolute(base)) refuse(`base is not absolute: ${base}`)
  const real = realOrRefuse(base, 'base')
  const repository = enclosingRepository(real)
  if (repository) refuse(`base lies inside a repository: ${repository}`)
  const dir = mkdtempSync(join(real, `wf-${label}-`))
  const token = randomUUID()
  writeFileSync(join(dir, MARKER), token, { flag: 'wx' })
  const { dev, ino } = lstatSync(dir)
  return Object.freeze({ dir, token, dev, ino })
}

/** The verified real path of an existing folder inside `root`. Called again before every action. */
export function verified(root: Root, dir: string | undefined): string {
  if (typeof dir !== 'string' || !isAbsolute(dir)) return refuse(`directory is not absolute: ${dir}`)
  let replaced = true
  try {
    const here = lstatSync(root.dir)
    replaced =
      here.dev !== root.dev || here.ino !== root.ino || readFileSync(join(root.dir, MARKER), 'utf8') !== root.token
  } catch {
    refuse(`the disposable root is gone: ${root.dir}`)
  }
  if (replaced) refuse(`the root was replaced: ${root.dir}`)
  const real = realOrRefuse(dir, 'directory')
  if (!statSync(real).isDirectory()) refuse(`not a directory: ${dir}`)
  if (!inside(root.dir, real)) refuse(`directory resolves outside the disposable root: ${dir} -> ${real}`)
  return real
}

export function makeDir(root: Root, dir: string): string {
  if (!isAbsolute(dir)) refuse(`directory is not absolute: ${dir}`)
  verified(root, dirname(dir))
  try {
    mkdirSync(dir)
  } catch (error) {
    refuse(`directory could not be made: ${(error as Error).message}`)
  }
  return verified(root, dir)
}

/** Is there anything at this name? A link counts, even one that leads nowhere. */
const present = (path: string) => lstatSync(path, { throwIfNoEntry: false })

/** Writes a file inside the root. The folder must exist, and a link is never written through. */
export function writeIn(root: Root, file: string, data: string, mode = 0o644): void {
  verified(root, dirname(file))
  if (present(file)?.isSymbolicLink()) refuse(`file is a link, which may lead outside the root: ${file}`)
  writeFileSync(file, data, { mode })
}

/** A link inside the root, to a place that may be anywhere in it. */
export function linkIn(root: Root, link: string, target: string): void {
  verified(root, dirname(link))
  verified(root, dirname(target))
  symlinkSync(target, link)
}

/** Removes one file or link inside the root. */
export function removeIn(root: Root, file: string): void {
  verified(root, dirname(file))
  unlinkSync(file)
}

/** Copies a file or tree into a place that does not exist yet, inside the root. */
export function copyInto(root: Root, from: string, to: string): void {
  if (!isAbsolute(from)) refuse(`source is not absolute: ${from}`)
  verified(root, dirname(to))
  if (present(to)) refuse(`target is already there: ${to}`)
  cpSync(from, to, { recursive: true })
}

/** No GIT_* from the caller, no user or system configuration, and no search above the disposable root. */
export function environment(root: Root, extra: Record<string, string> = {}): Record<string, string> {
  const clean = Object.fromEntries(
    Object.entries(process.env).filter(([name, value]) => value !== undefined && !name.startsWith('GIT_')),
  ) as Record<string, string>
  return {
    ...clean,
    HOME: root.dir,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CEILING_DIRECTORIES: root.dir,
    GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
    ...extra,
  }
}

interface RunOptions {
  allowFailure?: boolean
  env?: Record<string, string>
}

export function run(root: Root, dir: string | undefined, command: string, args: string[], options: RunOptions = {}) {
  const cwd = verified(root, dir)
  const done = spawnSync(command, args, { cwd, env: environment(root, options.env), encoding: 'utf8' })
  if (done.error) refuse(`${command} did not start: ${done.error.message}`)
  if (done.status !== 0 && !options.allowFailure) refuse(`${command} failed in ${cwd}: ${done.stderr.trim()}`)
  return { status: done.status, out: done.stdout.trim(), err: done.stderr.trim() }
}

const HOOKS_OFF = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false']
export const git = (root: Root, dir: string | undefined, args: string[], options?: RunOptions) =>
  run(root, dir, 'git', [...HOOKS_OFF, ...args], options)

/** `git init`, then proof that the repository Git will use is the one asked for. */
export function initRepository(root: Root, dir: string): string {
  makeDir(root, dir)
  git(root, dir, ['init', '-q', '-b', 'main', dir])
  const used = realpathSync.native(git(root, dir, ['rev-parse', '--absolute-git-dir']).out)
  if (!inside(verified(root, dir), used)) refuse(`git would use ${used}, not ${dir}`)
  return dir
}

/** Removes a root that this process made, after proving it is still that root. */
export function removeRoot(root: Root): void {
  verified(root, root.dir)
  rmSync(root.dir, { recursive: true })
}
