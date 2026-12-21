import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMANDS } from '../engine/cli/src/commands'
import { check, type Files } from './support/rules'
import { REPO } from './support/sandbox'

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules') return []
    return entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  })
}

const repository: Files = new Map(
  ['engine', 'library', 'profiles', 'projects', 'infra', 'test']
    .flatMap((top) => walk(join(REPO, top)))
    .filter((file) => !file.includes('/infra/runpod/schema/') && !file.includes('/infra/runpod/fixtures/'))
    .map((file) => [relative(REPO, file), readFileSync(file, 'utf8')]),
)
/** Fixtures are data for tests: they are judged as the layer they imitate, not as test code. */
const asLayers: Files = new Map([...repository].map(([file, text]) => [file.replace(/^test\/fixtures\//, ''), text]))
const inside = (dir: string) => (existsSync(dir) ? readdirSync(dir) : []).filter((name) => !name.endsWith('.md'))
const everywhere = (folder: string) => ['', 'test/fixtures'].flatMap((base) => inside(join(REPO, base, folder)))
const assetNames = everywhere('library/assets').flatMap((category) =>
  everywhere(`library/assets/${category}`).map((name) => name),
)
/** Read from the folders, so that a new asset, profile or project is covered the day it appears. */
const names = {
  assets: ['pip', ...assetNames],
  consumers: [...everywhere('profiles'), ...everywhere('projects')],
}

describe('boundaries', () => {
  it('hold over the product and the fixtures', () => {
    expect(check(asLayers, names)).toEqual([])
  })

  const plants: [string, string, string, string][] = [
    ['dependencies', 'engine/core/src/a.ts', "import x from '../../../infra/runpod/map'", 'engine imports infra'],
    ['dependencies', 'engine/core/src/a.ts', "const x = await import('../../../library/a')", 'engine imports library'],
    [
      'dependencies',
      'library/capabilities/x/a.ts',
      "import p from '../../../projects/a/b'",
      'library imports a project',
    ],
    ['dependencies', 'infra/runpod/a.ts', "export * from '../../library/a'", 'infra imports the library'],
    ['dependencies', 'projects/a/b.ts', 'export const a = 1', 'a project holds code'],
    ['carried', 'engine/core/src/a.ts', "import { x } from '@wonderframe/core'", 'an old import'],
    ['provider', 'engine/core/src/a.ts', "export const host = 'rest.runpod.io'", 'a provider host'],
    ['provider', 'engine/core/src/a.ts', "export const note = 'about $1.39 an hour'", 'a price'],
    ['provider', 'engine/core/src/a.ts', 'export const x = { usdPerHour: 2 }', 'a price literal'],
    ['provider', 'engine/core/src/a.ts', "export const gone = s === 'TERMINATED'", 'a pod status'],
    ['engine-vocabulary', 'engine/runner/a.ts', 'export const hero = 1', 'a role'],
    ['engine-vocabulary', 'engine/runner/a.ts', 'export const c = "h264"', 'a codec'],
    [
      'engine-vocabulary',
      'engine/runner/a.ts',
      ['const d = `use ', '{x} with optix`'].join('$'),
      'a driver, in a template',
    ],
    ['engine-vocabulary', 'engine/core/src/a.ts', "export const r = 'role:camera'", 'a role id'],
    ['capability-assets', 'library/capabilities/x/a.ts', 'export const a = "pip"', 'an asset in a capability'],
    ['capability-assets', 'library/capabilities/x/a.ts', 'export const a = `asset:characters/x`', 'an asset id'],
    ['own-tool', 'library/capabilities/x/a.ts', "export const t = 'blender'", "another's tool"],
    ['compositor', 'library/capabilities/compositor-x/a.ts', "import y from '../renderer-y/a'", 'a compositor import'],
    ['profile-files', 'profiles/a/materials/b.json', '{}', 'structure in a profile'],
    ['library-consumers', 'library/capabilities/x/a.ts', "const p = 'fixture-world'", 'a profile name'],
    ['library-consumers', 'library/capabilities/x/a.ts', "const p = '../projects/a'", 'a project path'],
    ['pure-frames', 'engine/core/src/a.ts', 'export const t = Date.now()', 'a clock'],
    ['pure-frames', 'engine/core/src/a.ts', 'export const t = new Date()', 'a clock'],
    [
      'pure-frames',
      'library/capabilities/x/a.ts',
      'const r = /a/.test(s) ? Math.random() : 0',
      'randomness after a regex',
    ],
    ['platform', 'engine/cli/src/a.ts', "if (process.platform === 'darwin') {}", 'an OS branch'],
    ['one-door', 'engine/cli/src/a.ts', 'provider.create(request)', 'a second door'],
    ['maintenance', 'engine/cli/src/a.ts', "const d = 'maintenance/reset.mjs'", 'maintenance'],
    [
      'no-local-render',
      'engine/cli/src/a.ts',
      "import { spawn } from 'node:child_process'\nspawn('blender')",
      'a renderer',
    ],
    ['no-local-render', 'engine/cli/src/a.ts', "runTool('/usr/local/bin/ffmpeg', [])", 'an encoder path'],
    [
      'no-local-render',
      'library/capabilities/x/a.ts',
      "import { renderStill } from '@remotion/renderer'",
      'renderStill',
    ],
    ['no-local-render', 'engine/cli/src/a.ts', "import { writeFileSync } from 'node:fs'", 'a second writer'],
    ['no-local-render', 'infra/runpod/a.ts', "import * as fs from 'node:fs'", 'every writer'],
    ['guard', 'test/a.test.ts', "import { mkdtempSync, readFileSync } from 'node:fs'", 'a test that writes'],
    ['guard', 'test/a.test.ts', "import { execSync } from 'node:child_process'", 'a test that runs'],
    ['file-type', 'engine/cli/src/a.js', 'export const a = 1', 'another spelling'],
    ['file-type', 'library/capabilities/x/a.py', 'import bpy', 'another spelling'],
    ['no-local-render', 'engine/cli/src/a.ts', "import { promises } from 'node:fs'", 'another spelling'],
    ['no-local-render', 'engine/cli/src/a.ts', "import fs from 'node:fs'", 'another spelling'],
    ['no-local-render', 'engine/cli/src/a.ts', "const fs = await import('node:fs')", 'another spelling'],
    ['no-local-render', 'engine/cli/src/a.ts', "process.getBuiltinModule('node:child_process')", 'another spelling'],
    ['no-local-render', 'engine/cli/src/a.ts', "import { createRequire } from 'node:module'", 'another spelling'],
    ['platform', 'engine/cli/src/a.ts', "import { platform } from 'node:os'", 'another spelling'],
    ['platform', 'engine/cli/src/a.ts', "import { openWith } from './spawn'", 'opening, outside the adapters'],
    ['guard', 'test/a.test.ts', "import { writeWhole } from '../engine/cli/src/write'", 'another spelling'],
    ['guard', 'test/a.test.ts', "const fs = await import('node:fs')", 'another spelling'],
    ['one-door', 'engine/cli/src/a.ts', "provider['create'](request)", 'another spelling'],
    ['one-door', 'engine/cli/src/a.ts', 'const { create } = provider', 'another spelling'],
    ['pure-frames', 'engine/core/src/a.ts', 'const t = process.hrtime()', 'another spelling'],
    ['pure-frames', 'engine/core/src/a.ts', 'const t = Date()', 'another spelling'],
    ['pure-frames', 'engine/core/src/a.ts', 'const r = randomBytes(8)', 'another spelling'],
    ['engine-vocabulary', 'engine/core/src/a.ts', "export const c = 'vp9'", 'another spelling'],
    ['engine-vocabulary', 'engine/core/src/a.ts', 'export const camera = 1', 'another spelling'],
    ['own-tool', 'infra/runpod/a.ts', "const c = 'remotion render'", 'another spelling'],
    ['capability-import', 'library/capabilities/x/a.ts', "import y from '../y/a'", 'another spelling'],
    ['capability-assets', 'library/capabilities/x/a.ts', "const a = 'block'", 'another spelling'],
    ['library-consumers', 'library/capabilities/x/a.ts', "const p = 'fixture-film'", 'another spelling'],
    ['guard', 'test/a.test.ts', "import { promises } from 'node:fs'", 'another writer'],
    ['platform', 'engine/cli/src/a.ts', "import os from 'node:os'", 'the system asked'],
    ['platform', 'engine/cli/src/a.ts', 'const { platform } = process', 'the process taken apart'],
    ['platform', 'engine/cli/src/a.ts', "import { platform } from 'node:process'", 'the process imported'],
    ['platform', 'engine/cli/src/a.ts', "import * as spawn from './spawn'", 'every tool taken, opening with it'],
  ]
  it.each(plants)('%s is caught: %s (%s)', (rule, file, source) => {
    const planted = new Map([...asLayers, [file, source]])
    expect(check(planted, names).map((each) => each.rule)).toContain(rule)
  })

  it('a comment may mention anything', () => {
    const planted = new Map([['engine/core/src/a.ts', '// blender, runpod, Date.now()\n/* pip */ export const a = 1']])
    expect(check(planted, names)).toEqual([])
  })
})

describe('the command registry', () => {
  const table = (text: string) =>
    [...text.matchAll(/^\| `(\w+)` +\| (\w+) +\| (\w+) +\| (M\d) +\|$/gm)].map((m) => m.slice(1).join(' '))
  const registry = COMMANDS.map((c) => `${c.verb} ${c.class} ${c.claude} ${c.milestone}`)
  const documented = readFileSync(join(REPO, 'docs/commands.md'), 'utf8')

  it('matches its table', () => {
    expect(table(documented)).toEqual(registry)
  })
  it('a missing class or another class is caught', () => {
    expect(table(documented.replace(/(`doctor` +\| )read/, '$1manage'))).not.toEqual(registry)
    expect(table(documented.replace(/(`doctor` +\| )read/, '$1'))).not.toEqual(registry)
  })
  it('the skills name only commands that exist', () => {
    const unknown = (text: string) =>
      [...text.matchAll(/wf(?: --)? ([a-z][a-z0-9-]*)/g)]
        .map((m) => m[1])
        .filter((v) => !COMMANDS.some((c) => c.verb === v))
    const skills = walk(join(REPO, '.claude/skills')).map((file) => readFileSync(file, 'utf8'))
    expect(skills.length).toBe(3)
    for (const skill of skills) {
      expect(unknown(skill)).toEqual([])
      expect(skill).not.toMatch(/asset:[a-z]|profiles\/[a-z]|projects\/[a-z]|fixture-|\bpip\b/i)
    }
    expect(unknown('run `npm run wf -- publish`')).toEqual(['publish'])
  })
})

describe('the workflows and dependencies', () => {
  it('grant only what they need and never use pull_request_target', () => {
    for (const file of walk(join(REPO, '.github/workflows'))) {
      const text = readFileSync(file, 'utf8')
      expect(text).toMatch(/^permissions:\n {2}contents: read$/m)
      expect(text).not.toContain('pull_request_target')
      for (const [, action] of text.matchAll(/uses: (\S+)/g)) expect(action).toMatch(/@[0-9a-f]{40}$/)
    }
  })
  it('install no renderer, codec or React package', () => {
    const lock = JSON.parse(readFileSync(join(REPO, 'package-lock.json'), 'utf8')).packages
    const bad = /(^|\/)(remotion|@remotion|react|react-dom|ffmpeg|ffmpeg-static|puppeteer|sharp|canvas|three)($|\/)/
    expect(Object.keys(lock).filter((name) => bad.test(name))).toEqual([])
    expect(bad.test('node_modules/@remotion/renderer')).toBe(true)
  })
})
