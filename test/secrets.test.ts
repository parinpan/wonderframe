/** M0 criterion 7: a planted key is found by the pinned scanner, before it is committed. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { REPO } from './support/sandbox'
import { copyInto, git, initRepository, makeRoot, removeRoot, run, writeIn } from './support/workdir'

const root = makeRoot('secrets')
afterAll(() => removeRoot(root))

const tool = (name: string, repo: string, command = 'scan') =>
  run(root, repo, process.execPath, [join(REPO, 'tools', name), command, repo], { allowFailure: true })

/** A fresh checkout has no pinned scanner until it is installed. CI installs it, so there it may not be skipped. */
const installed = existsSync(join(REPO, '.tools'))
const needsScanner = it.skipIf(!installed && process.env.CI !== 'true')

function staged(name: string): string {
  const repo = initRepository(root, join(root.dir, name))
  writeIn(root, join(repo, 'notes.txt'), 'nothing to see\n')
  git(root, repo, ['add', '-A'])
  return repo
}

/** Made here, so that no key is ever stored in this repository. */
function plantKey(repo: string): string {
  run(root, repo, 'ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', join(repo, 'planted')])
  git(root, repo, ['add', '-A'])
  return readFileSync(join(repo, 'planted'), 'utf8').split('\n')[1] as string
}

describe('the built-in scan', () => {
  it('passes clean work and stops a private key, staged or committed', () => {
    const repo = staged('built-in')
    expect(tool('secrets.mjs', repo).status).toBe(0)
    const secret = plantKey(repo)
    const found = tool('secrets.mjs', repo)
    expect(found.status).toBe(1)
    expect(found.err).toContain('planted: looks like a private key')
    expect(found.out + found.err).not.toContain(secret)
    git(root, repo, ['commit', '-qm', 'planted'])
    git(root, repo, ['rm', '-qf', 'planted'])
    git(root, repo, ['commit', '-qm', 'removed'])
    expect(tool('secrets.mjs', repo).status).toBe(0)
    expect(tool('secrets.mjs', repo, 'scan-all').status).toBe(1)
  })

  it('reads a line that looks like a file header as content', () => {
    const repo = staged('header')
    writeIn(root, join(repo, 'a.txt'), `++ ${['-----BEGIN', 'PRIVATE KEY-----'].join(' ')}\n`)
    git(root, repo, ['add', '-A'])
    expect(tool('secrets.mjs', repo).status).toBe(1)
  })

  it('stops an export bundle by its mark', () => {
    const repo = staged('bundle')
    writeIn(root, join(repo, 'saved.json'), JSON.stringify({ mark: ['wonderframe', 'export', 'bundle'].join('-') }))
    git(root, repo, ['add', '-A'])
    expect(tool('secrets.mjs', repo).status).toBe(1)
  })
})

describe('the pinned scanner', () => {
  needsScanner('passes clean work and stops a private key', () => {
    const repo = staged('pinned')
    expect(tool('gitleaks.mjs', repo).status).toBe(0)
    const secret = plantKey(repo)
    const found = tool('gitleaks.mjs', repo)
    expect(found.status).toBe(1)
    expect(found.out + found.err).not.toContain(secret)
  })
})

describe('the hook', () => {
  it('runs both scans before every commit', () => {
    const hook = readFileSync(join(REPO, '.githooks/pre-commit'), 'utf8')
    expect(hook).toContain('set -e')
    expect(hook).toContain('node tools/secrets.mjs scan')
    expect(hook).toContain('node tools/gitleaks.mjs scan')
    expect(hook).toContain('npm run -s check')
  })

  it('really stops a commit that holds a planted key', () => {
    const repo = staged('hook')
    plantKey(repo)
    // The real hook and built-in scan, run by Git itself. They stop before anything that needs the project.
    for (const dir of ['.githooks', 'tools']) copyInto(root, join(REPO, dir), join(repo, dir))
    const args = ['-c', `core.hooksPath=${join(repo, '.githooks')}`, 'commit', '-qm', 'planted']
    const done = run(root, repo, 'git', args, { allowFailure: true })
    expect(done.status).not.toBe(0)
    expect(done.err).toContain('looks like a private key')
  })
})
