/** M0 criterion 7: a planted key is found by the pinned scanner, before it is committed. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { REPO } from './support/sandbox'
import { git, initRepository, makeRoot, removeRoot, run, writeIn } from './support/workdir'

const root = makeRoot('secrets')
afterAll(() => removeRoot(root))

const scan = (repo: string) =>
  run(root, repo, process.execPath, [join(REPO, 'tools/gitleaks.mjs'), 'scan', repo], { allowFailure: true })

describe('the secret scan', () => {
  it('passes clean work and stops a private key', () => {
    const repo = initRepository(root, join(root.dir, 'repo'))
    writeIn(root, join(repo, 'notes.txt'), 'nothing to see\n')
    git(root, repo, ['add', '-A'])
    expect(scan(repo).status).toBe(0)
    // Made here, so that no key is ever stored in this repository.
    run(root, repo, 'ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', join(repo, 'planted')])
    git(root, repo, ['add', '-A'])
    const found = scan(repo)
    expect(found.status).toBe(1)
    expect(found.out + found.err).not.toContain(readFileSync(join(repo, 'planted'), 'utf8').split('\n')[1])
  })

  it('runs before every commit', () => {
    const hook = readFileSync(join(REPO, '.githooks/pre-commit'), 'utf8')
    expect(hook).toContain('set -e')
    expect(hook).toContain('node tools/gitleaks.mjs scan')
    expect(existsSync(join(REPO, 'tools/gitleaks.mjs'))).toBe(true)
  })
})
