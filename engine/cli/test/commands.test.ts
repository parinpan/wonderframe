import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { type CommandOptions, runCommand } from '../src/commands'
import { Workspace } from '../src/workspace'

/* Through the same door as `wf`, so that a protection that is no longer connected is noticed. */

const PLAIN: CommandOptions = { calibrate: false, refresh: false, record: false, jobs: false }

let where: Workspace
beforeEach(async () => {
  where = new Workspace(await mkdtemp(join(tmpdir(), 'wonderframe-commands-')))
  await mkdir(join(where.projects, 'tea'), { recursive: true })
})
afterEach(() => rm(where.root, { recursive: true }))

const wf = (words: string, options: Partial<CommandOptions> = {}) =>
  runCommand(words.split(' '), { ...PLAIN, ...options }, where)

test('a film cannot be exported in a look its project did not choose', async () => {
  await expect(wf('final tea', { profile: 'another' })).rejects.toThrow('--profile is for looking')
  await expect(wf('survey tea', { profile: 'another' })).rejects.toThrow('no project.json')
})

test('nothing is made from a finished project, and losing its work is an error', async () => {
  const declaration = { list: 'references.sha256', sha256: 'of a list that is gone' }
  await writeFile(join(where.projects, 'tea', 'protected.json'), JSON.stringify(declaration))
  for (const command of ['draft', 'final', 'narrate', 'board']) {
    await expect(wf(`${command} tea`)).rejects.toThrow('tea is finished')
  }
  await expect(wf('verify')).rejects.toThrow('tea is not as it was')
  await expect(wf('verify tea')).rejects.toThrow('tea is not as it was')
})
