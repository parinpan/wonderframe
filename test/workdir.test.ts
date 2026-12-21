/**
 * Regression tests for the incident of 2026-12-21. The process stands in a decoy "real" repository throughout, as the
 * shell did then, and the decoy must be byte-identical after every refusal.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, lstatSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  copyInto,
  git,
  initRepository,
  makeDir,
  makeRoot,
  type Root,
  removeRoot,
  run,
  WorkdirError,
  writeIn,
} from './support/workdir'

const startedIn = process.cwd()
let outer: Root
let root: Root
let decoy: string
let pristine: string

function fingerprint(dir: string): string {
  const hash = createHash('sha256')
  const walk = (at: string) => {
    for (const name of readdirSync(at).sort()) {
      const file = join(at, name)
      const stat = lstatSync(file)
      hash.update(`${relative(dir, file)}\0${stat.mode}\0${stat.mtimeMs}\0${stat.size}\0`)
      if (stat.isDirectory()) walk(file)
      else if (stat.isFile()) hash.update(readFileSync(file))
    }
  }
  walk(dir)
  return hash.digest('hex')
}

function refusedAndUntouched(act: () => unknown, reason: RegExp): void {
  expect(act).toThrow(WorkdirError)
  expect(act).toThrow(reason)
  expect(fingerprint(decoy)).toBe(pristine)
}

beforeAll(() => {
  outer = makeRoot('decoy')
  decoy = join(outer.dir, 'real-repository')
  initRepository(outer, decoy)
  writeIn(outer, join(decoy, 'film.txt'), 'the owner’s work')
  git(outer, decoy, ['add', '-A'])
  git(outer, decoy, ['commit', '-qm', 'real work'])
  root = makeRoot('work')
  process.chdir(decoy)
})
beforeEach(() => {
  pristine = fingerprint(decoy)
})
afterAll(() => {
  process.chdir(startedIn)
  removeRoot(root)
  removeRoot(outer)
})

describe('the working-directory guard', () => {
  it('control: the old pattern does write into the real repository', () => {
    const copy = join(outer.dir, 'copy')
    cpSync(decoy, copy, { recursive: true })
    const untouched = fingerprint(copy)
    const old = 'cd "$1" 2>/dev/null; mkdir home; git init -q --bare u.git'
    spawnSync('bash', ['-c', old, 'bash', join(root.dir, 'missing')], { cwd: copy })
    expect(existsSync(join(copy, 'home')) && existsSync(join(copy, 'u.git'))).toBe(true)
    expect(fingerprint(copy)).not.toBe(untouched)
  })

  it('a missing directory aborts before the command runs', () => {
    const missing = join(root.dir, 'missing')
    refusedAndUntouched(() => run(root, missing, 'mkdir', ['home']), /does not exist/)
    refusedAndUntouched(() => git(root, missing, ['init', '--bare', 'u.git']), /does not exist/)
    refusedAndUntouched(() => initRepository(root, join(missing, 'u.git')), /does not exist/)
  })

  it.each(['.', '', 'u.git', undefined])('refuses the relative or empty directory %j', (dir) => {
    refusedAndUntouched(() => run(root, dir, 'mkdir', ['home']), /not absolute/)
  })

  it('refuses the real repository, and a link to it', () => {
    refusedAndUntouched(() => run(root, decoy, 'mkdir', ['home']), /outside the disposable root/)
    const link = join(root.dir, 'link')
    symlinkSync(decoy, link)
    refusedAndUntouched(() => run(root, link, 'mkdir', ['home']), /outside the disposable root/)
    refusedAndUntouched(() => makeDir(root, join(link, 'home')), /outside the disposable root/)
    refusedAndUntouched(() => run(root, join(root.dir, '..'), 'mkdir', ['home']), /outside the disposable root/)
  })

  it('never writes through a link that leads nowhere', () => {
    const target = join(outer.dir, 'outside.txt')
    symlinkSync(target, join(root.dir, 'dangling'))
    expect(() => writeIn(root, join(root.dir, 'dangling'), 'x')).toThrow(/link/)
    expect(() => copyInto(root, join(decoy, 'film.txt'), join(root.dir, 'dangling'))).toThrow(/already there/)
    expect(existsSync(target)).toBe(false)
  })

  it('never makes a root inside a repository, or in a missing or relative place', () => {
    refusedAndUntouched(() => makeRoot('x', decoy), /inside a repository/)
    refusedAndUntouched(() => makeRoot('x', join(decoy, '.git')), /inside a repository/)
    refusedAndUntouched(() => makeRoot('x', join(tmpdir(), 'wf-no-such-place')), /does not exist/)
    refusedAndUntouched(() => makeRoot('x', '.'), /not absolute/)
  })

  it('ignores an inherited GIT_DIR', () => {
    process.env.GIT_DIR = join(decoy, '.git')
    process.env.GIT_WORK_TREE = decoy
    try {
      const dir = initRepository(root, join(root.dir, 'env'))
      git(root, dir, ['commit', '-q', '--allow-empty', '-m', 'fixture'])
      expect(git(root, dir, ['rev-list', '--count', '--all']).out).toBe('1')
    } finally {
      delete process.env.GIT_DIR
      delete process.env.GIT_WORK_TREE
    }
    expect(fingerprint(decoy)).toBe(pristine)
  })

  it('lets Git find no repository above the disposable root', () => {
    const plain = makeDir(root, join(root.dir, 'plain'))
    expect(git(root, plain, ['rev-parse', '--git-dir'], { allowFailure: true }).status).not.toBe(0)
  })

  it('aborts everything after a failed initialisation or command', () => {
    const taken = makeDir(root, join(root.dir, 'taken'))
    refusedAndUntouched(() => initRepository(root, taken), /could not be made/)
    refusedAndUntouched(() => git(root, taken, ['rev-parse', 'HEAD']), /failed in/)
  })

  it('refuses a root that was swapped for another directory', () => {
    const other = makeRoot('swap')
    renameSync(other.dir, `${other.dir}.moved`)
    symlinkSync(decoy, other.dir)
    refusedAndUntouched(() => run(other, other.dir, 'mkdir', ['home']), /gone|replaced/)
    unlinkSync(other.dir)
    renameSync(`${other.dir}.moved`, other.dir)
    removeRoot(other)
  })
})
