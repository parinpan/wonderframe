import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { type CommandOptions, runCommand, usage } from '../src/commands'
import { FinishedProject } from '../src/finished-project'
import { ProjectFolder } from '../src/project-folder'
import { Workspace } from '../src/workspace'

/* An invented finished film, through the same door as `wf`. */

const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const DECLARED = '{ "scenes": [] }'
const WORDS = '{}'
const FILES = { 'out/tea/tea.mp4': 'a film', 'projects/tea/plates/0000.png': 'a frame' }
const RECORD = {
  id: 'tea',
  summary: 'How tea is made.',
  keywords: ['kettle'],
  status: 'finished',
  madeWith: { engine: 'an engine that is gone', tag: 'tea-references', archive: 'archived/tea' },
  films: [{ id: 'tea', title: 'How tea is made', file: 'out/tea/tea.mp4', declared: 'record/tea.json' }],
  kept: { words: 'words.json' },
  sha256: { 'record/tea.json': sha(DECLARED), 'words.json': sha(WORDS) },
}
const PLAIN: CommandOptions = { calibrate: false, record: false, jobs: false }

let where: Workspace
const film = (name: string) => join(where.projects, 'tea', name)
const write = async (path: string, text: string) => {
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, text)
}
const wf = (words: string) => runCommand(words.split(' '), PLAIN, where)
const finished = () => new FinishedProject(where.root, new ProjectFolder('tea', where.projects, 'tea'))
const said = async (words: string) => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  try {
    await wf(words)
    return log.mock.calls.map((call) => String(call[0])).join('\n')
  } finally {
    log.mockRestore()
  }
}

beforeEach(async () => {
  where = new Workspace(await mkdtemp(join(tmpdir(), 'wonderframe-finished-')))
  for (const [name, text] of Object.entries(FILES)) await write(join(where.root, name), text)
  const list = Object.entries(FILES)
    .map(([name, text]) => `${sha(text)}  ${name}\n`)
    .join('')
  await write(film('references.sha256'), list)
  await write(film('protected.json'), JSON.stringify({ list: 'references.sha256', sha256: sha(list) }))
  await write(film('project.json'), JSON.stringify(RECORD))
  await write(film('record/tea.json'), DECLARED)
  await write(film('words.json'), WORDS)
})
afterEach(() => rm(where.root, { recursive: true }))

test('what it was and what made it can be read, and nothing else is done with it', async () => {
  expect(await said('verify tea')).toBe('tea: exactly as it was')
  const told = await said('explain tea')
  for (const part of [
    'tea: How tea is made.',
    'wf verify tea checks its 2 protected files',
    'Made with an engine that is gone.',
    'Git tag tea-references',
    'archive archived/tea (not on this computer)',
    'out/tea/tea.mp4, declared in record/tea.json',
    'words: words.json',
    'Its own names: kettle',
  ]) {
    expect(told).toContain(part)
  }
  await mkdir(join(where.root, 'archived/tea'), { recursive: true })
  expect(await said('explain tea')).toContain('archive archived/tea (here)')

  // Every other command, whatever it would make.
  const commands = usage()
    .split('\n')
    .flatMap((line) => /^wf (\S+) <project>/.exec(line)?.[1] ?? [])
  expect(commands.length).toBeGreaterThan(10)
  for (const command of commands.filter((name) => name !== 'explain')) {
    await expect(wf(`${command} tea`), command).rejects.toThrow('tea is finished, so nothing is made from it')
  }
})

test('a record that is gone, or says what is not so, is as wrong as a lost file', async () => {
  const verified = () => wf('verify tea')
  const rewrite = (changes: object) => write(film('project.json'), JSON.stringify({ ...RECORD, ...changes }))

  await rm(film('project.json'))
  await expect(verified()).rejects.toThrow(/tea is not as it was:\n {2}there is no .*project\.json/)
  await expect(wf('explain tea')).rejects.toThrow('there is no')

  await rewrite({ id: 'coffee' })
  await expect(verified()).rejects.toThrow('calls itself "coffee"')

  // A film that may still change is no finished film.
  const unprotected = [{ ...RECORD.films[0], file: 'out/tea/tea-draft.mp4' }]
  await rewrite({ films: unprotected })
  await expect(verified()).rejects.toThrow('tea: out/tea/tea-draft.mp4 is not among the files that may never change')

  await rewrite({})
  await rm(film('record/tea.json'))
  await rm(film('words.json'))
  await expect(verified()).rejects.toThrow('tea: record/tea.json is missing\n  its words, words.json, is missing')

  // Choices are for films still being made.
  await write(film('project.json'), JSON.stringify({ id: 'tea', summary: 'How tea is made.', keywords: [] }))
  await expect(verified()).rejects.toThrow('status')
})

test('what a record points to is its own, and as it was, which a checkout without the films can tell', async () => {
  const told = () => finished().recordProblems()
  const rewrite = (changes: object) => write(film('project.json'), JSON.stringify({ ...RECORD, ...changes }))
  // The films themselves are not needed.
  await rm(join(where.root, 'out'), { recursive: true })
  expect(await told()).toEqual([])

  await write(film('words.json'), '{ "changed": true }')
  expect(await told()).toEqual(['its words, words.json, has changed'])
  await write(film('words.json'), WORDS)

  await write(join(where.projects, 'coffee', 'words.json'), WORDS)
  await rewrite({ kept: { words: '../coffee/words.json' } })
  expect(await told()).toContain('its words, ../coffee/words.json, is not in the project')

  // A name that only begins with two dots is still inside.
  await write(film('..words.json'), WORDS)
  await rewrite({ kept: { words: '..words.json' }, sha256: { ...RECORD.sha256, '..words.json': sha(WORDS) } })
  expect(await told()).toEqual(['words.json has a checksum, and nothing points to it'])

  const { 'words.json': _, ...fewer } = RECORD.sha256
  await rewrite({ sha256: fewer })
  expect(await told()).toEqual(['its words, words.json, has no checksum in the record'])
})
