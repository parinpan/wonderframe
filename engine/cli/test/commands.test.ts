import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { type CommandOptions, runCommand } from '../src/commands'
import { Workspace } from '../src/workspace'

/* Through the same door as `wf`, so that a protection that is no longer connected is noticed. */

const PLAIN: CommandOptions = { calibrate: false, record: false, jobs: false }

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

test("a profile's own film is found beside it, and keeps its work to itself", async () => {
  const film = join(where.profiles, 'porcelain/films/tea')
  await mkdir(film, { recursive: true })
  // It is looked for there, and not among the projects, where another film has the same name.
  await expect(wf('survey porcelain/tea')).rejects.toThrow(`${film}`)
  expect(where.shelfOf('tea')).toEqual({ folder: where.projects, name: 'tea' })
  expect(where.cacheOf('porcelain/tea')).not.toBe(where.cacheOf('tea'))
})

test.each(['../../tea', 'more/porcelain/tea', '/tea', 'tea/', 'porcelain/../tea', '', '.'])(
  '"%s" is no film, because a name never leads out of the workspace',
  async (id) => {
    expect(() => where.shelfOf(id)).toThrow('is not a project id')
    if (id) await expect(wf(`survey ${id}`)).rejects.toThrow('is not a project id')
  },
)

test('nothing is made from a finished project, and losing its work is an error', async () => {
  const declaration = { list: 'references.sha256', sha256: 'of a list that is gone' }
  await writeFile(join(where.projects, 'tea', 'protected.json'), JSON.stringify(declaration))
  for (const command of ['draft', 'final', 'narrate', 'board']) {
    await expect(wf(`${command} tea`)).rejects.toThrow('tea is finished')
  }
  await expect(wf('verify')).rejects.toThrow('tea is not as it was')
  await expect(wf('verify tea')).rejects.toThrow('tea is not as it was')
})

test("a profile's own film may be finished too, and is watched with the others", async () => {
  const film = join(where.profiles, 'porcelain/films/tea')
  await mkdir(film, { recursive: true })
  await expect(wf('verify')).rejects.toThrow('no project here declares finished work')
  await writeFile(join(film, 'protected.json'), JSON.stringify({ list: 'gone.sha256', sha256: 'of nothing' }))
  await expect(wf('verify')).rejects.toThrow('porcelain/tea is not as it was')
  await expect(wf('verify porcelain/tea')).rejects.toThrow('porcelain/tea is not as it was')
})
