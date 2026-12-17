import { execFile } from 'node:child_process'
import { relative } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const OUTPUT_LIMIT_BYTES = 50_000_000
/** What no film is made from, unless one of its files is in there. */
const BESIDE_THE_POINT = ['**/*.md', '**/test/**', '**/docs/**', '**/benchmarks/**']
/** Someone else's files. A lock has their exact version or their hash. */
const NOT_OURS = /^(\/|node_modules\/)/
/** What tools leave beside our files, and nothing reads. */
const LEFT_BY_TOOLS =
  /(^|\/)(node_modules|__pycache__|\.ruff_cache|\.remotion)\/$|(^|\/)\.DS_Store$|\.(tsbuildinfo|blend1)$/
const MOST_LISTED = 10
const IGNORED = ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory', '--']
const STATUS = ['-c', 'status.renames=false', 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--']

export interface Inputs {
  readonly root: string
  /** Absolute, with code and data that the film is worked out from. */
  readonly folders: readonly string[]
  /** Files that end up in its pictures, by their path from the root. */
  readonly files: readonly string[]
}

/** The commit that holds everything a film is made from, or why there is none. */
export async function commitOf({ root, folders, files }: Inputs): Promise<{
  commit: string | null
  problems: string[]
}> {
  const git = gitIn(root)
  const commit = await git('rev-parse', '--verify', 'HEAD').catch(() => undefined)
  if (commit === undefined) {
    return { commit: null, problems: ['nothing here is committed to Git, so nobody could make this film again'] }
  }
  const places = [...folders.map((folder) => relative(root, folder)), 'package.json', 'package-lock.json']
  const excluded = BESIDE_THE_POINT.map((pattern) => `:(exclude,glob)${pattern}`)
  const own = files.filter(isOurs)
  // Without a name, Git would speak of everything there is.
  const named = own.length > 0 ? [...STATUS, ...own] : undefined
  const said = [await git(...STATUS, ...places, ...excluded), named ? await git('--literal-pathspecs', ...named) : '']
  const changed = new Set(said.flatMap(listed).map((line) => line.replace(/^.. /, '')))
  const tracked = new Set(listed(await git('--literal-pathspecs', 'ls-files', '-z', '--', ...own)))
  const mentioned = new Set(own)
  // A film is also worked out from files that no renderer reads, such as its shots. Git names a folder outside these
  // when a pathspec excludes anything, so nothing is excluded here.
  const ignored = listed(await git(...IGNORED, ...places))
  return {
    commit: commit.trim(),
    problems: [
      ...shortened('not committed', [...changed]),
      // Git says nothing of files it was told to ignore.
      ...shortened('not in Git', [
        ...own.filter((file) => !tracked.has(file) && !changed.has(file)),
        ...ignored.filter((file) => !LEFT_BY_TOOLS.test(file) && !mentioned.has(file)),
      ]),
    ],
  }
}

/** A file in the repository, rather than someone else's. */
export function isOurs(file: string): boolean {
  return !NOT_OURS.test(file)
}

function shortened(what: string, files: readonly string[]): string[] {
  const more = files.length - MOST_LISTED
  return [
    ...files.slice(0, MOST_LISTED).map((file) => `${what}: ${file}`),
    ...(more > 0 ? [`${what}: ${more} more`] : []),
  ]
}

const listed = (text: string) => text.split('\0').filter((line) => line !== '')

/** A hook sets variables that would send Git to the repository being committed to, wherever it is asked. */
function gitIn(root: string) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  return async (...args: string[]) => {
    const { stdout } = await run('git', ['-C', root, ...args], { env, maxBuffer: OUTPUT_LIMIT_BYTES })
    return stdout
  }
}
