import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm, symlink, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { entriesOf, InputSnapshot, RenderCache, trimTogether } from '../src'

const MAKER = join(import.meta.dirname, 'support/make-numbers.ts')
const ID = { name: 'numbers', key: 'one' }
const NAMES = ['0.txt', '1.txt', '2.txt']
const PROCESS_TIMEOUT_MS = 60_000

let folder: string
let path: string
let log: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wonderframe-cache-'))
  path = join(folder, 'cache')
  log = join(folder, 'made.txt')
  await writeFile(log, '')
})
afterEach(() => rm(folder, { recursive: true }))

/** Asks for files in this process. Returns what they say, and which had to be made. */
async function ask(names: readonly string[], id = ID) {
  const cache = await RenderCache.open(path)
  const made: string[] = []
  const view = await cache.fill(id, names, async (missing, into) => {
    made.push(...missing)
    for (const name of missing) await cache.publish(into, name, `this is ${name}`)
  })
  const read = () => Promise.all(names.map((name) => readFile(join(view, name), 'utf8')))
  return { made, read, texts: await read() }
}

const right = (names: readonly string[]) => names.map((name) => `this is ${name}`)
const entry = () => join(path, 'entries', 'numbers-one')
const stored = async (name: string) =>
  join(entry(), (await readdir(entry())).find((file) => file.startsWith(name.replace('.txt', '-'))) ?? 'none')

function inAnotherProcess(count: number, milliseconds: number): ChildProcess {
  const args = ['--import', 'tsx', MAKER, path, String(count), String(milliseconds), log]
  return spawn(process.execPath, args, { stdio: 'ignore' })
}
const madeElsewhere = async () => (await readFile(log, 'utf8')).split('\n').filter((line) => line !== '')

test('nothing is made twice', async () => {
  expect((await ask(NAMES)).made).toEqual(NAMES)
  expect((await ask(NAMES)).made).toEqual([])
  expect((await ask([...NAMES, '3.txt'])).made).toEqual(['3.txt'])
})

test.each([
  ['changed', (file: string) => writeFile(file, 'this is wrong')],
  ['cut short', (file: string) => truncate(file, 4)],
  ['empty', (file: string) => truncate(file, 0)],
  ['gone', (file: string) => rm(file)],
])('a file that is %s is made again, and only that one', async (_, harm) => {
  await ask(NAMES)
  await harm(await stored('1.txt'))
  const { made, texts } = await ask(NAMES)
  expect(made).toEqual(['1.txt'])
  expect(texts).toEqual(right(NAMES))
  expect((await ask(NAMES)).made).toEqual([])
})

test('finding makes nothing, and half an entry is not found', async () => {
  const find = async (names: readonly string[]) => (await RenderCache.open(path)).find(ID, names)
  expect(await find(NAMES)).toBeUndefined()
  await ask(NAMES)
  const view = await find(NAMES)
  expect(await readFile(join(view ?? '', '1.txt'), 'utf8')).toBe('this is 1.txt')
  expect(await find([...NAMES, '3.txt'])).toBeUndefined()
})

test('looking finds whatever is there, reads nothing twice, and passes over what is damaged', async () => {
  const cache = await RenderCache.open(path)
  expect([...(await cache.look(ID)).names]).toEqual([])
  await ask(['0.txt', '1.txt'])
  await writeFile(await stored('1.txt'), 'this is wrong')
  const held = await cache.look(ID)
  expect([...held.names]).toEqual(['0.txt'])
  expect(await readFile(join(held.folder, '0.txt'), 'utf8')).toBe('this is 0.txt')
  await ask(NAMES)
  expect([...(await cache.look(ID)).names].sort()).toEqual(NAMES)
})

test('every version of a thing can be found again, the last used first', async () => {
  for (const key of ['a', 'b', 'c']) {
    await ask(NAMES, { name: 'numbers', key })
    await pause(20)
  }
  await ask(NAMES, { name: 'numbers', key: 'a' })
  await ask(NAMES, { name: 'numbers-odd', key: 'z' })
  expect(await (await RenderCache.open(path)).keysOf('numbers')).toEqual(['a', 'c', 'b'])
  // Trimmed by another command between the listing and the look: not there, and no error.
  await symlink(join(path, 'gone'), join(path, 'entries', 'numbers-d'))
  expect(await (await RenderCache.open(path)).keysOf('numbers')).toEqual(['a', 'c', 'b'])
})

test('a maker that leaves something out is an error, not a gap', async () => {
  const cache = await RenderCache.open(path)
  await expect(cache.fill(ID, NAMES, async () => undefined)).rejects.toThrow('made without 0.txt, 1.txt, 2.txt')
})

test('what a command holds stays whole when the cache is trimmed or deleted', async () => {
  const held = await ask(NAMES)
  await (await RenderCache.open(path)).trim(0)
  expect(await readdir(join(path, 'entries'))).toEqual([])
  expect(await held.read()).toEqual(right(NAMES))
  await rm(join(path, 'entries'), { recursive: true })
  expect((await ask(NAMES)).texts).toEqual(right(NAMES))
})

test('trimming drops what was used longest ago, and never what is being made', async () => {
  for (const key of ['old', 'used', 'new']) {
    await ask(NAMES, { name: 'numbers', key })
    await pause(20)
  }
  await ask(NAMES, { name: 'numbers', key: 'used' })
  const cache = await RenderCache.open(path)
  const bytes = right(NAMES).join('').length
  await cache.trim(2 * bytes)
  expect((await readdir(join(path, 'entries'))).sort()).toEqual(['numbers-new', 'numbers-used'])

  await cache.fill(ID, ['0.txt'], async (_, into) => {
    await cache.publish(into, '0.txt', 'kept')
    expect(await cache.trim(0)).toMatchObject({ removed: 2, busy: 1 })
    expect(await readdir(join(path, 'entries'))).toEqual(['numbers-one'])
  })
})

test('caches are trimmed together, by when each thing was used and not by which cache it is in', async () => {
  const other = join(folder, 'other')
  const askIn = async (cache: string, key: string) => {
    const opened = await RenderCache.open(cache)
    await opened.fill({ name: 'numbers', key }, NAMES, async (missing, into) => {
      for (const name of missing) await opened.publish(into, name, `this is ${name}`)
    })
    await pause(20)
  }
  await askIn(path, 'oldest')
  await askIn(other, 'old')
  await askIn(path, 'new')
  await askIn(other, 'newest')
  const bytes = right(NAMES).join('').length
  const nowhere = join(folder, 'never-made')
  expect(await entriesOf(nowhere)).toEqual([])

  const trimmed = await trimTogether([path, other, nowhere], 2 * bytes)
  expect(trimmed).toEqual({ freedBytes: 2 * bytes, keptBytes: 2 * bytes, removed: 2, busy: 0 })
  expect(await readdir(join(path, 'entries'))).toEqual(['numbers-new'])
  expect(await readdir(join(other, 'entries'))).toEqual(['numbers-newest'])
})

test(
  'when two commands want the same thing, one makes it and the other waits',
  async () => {
    const both = [inAnotherProcess(20, 20), inAnotherProcess(20, 20)]
    const codes = await Promise.all(both.map((child) => once(child, 'close')))
    expect(codes.map(([code]) => code)).toEqual([0, 0])
    expect((await madeElsewhere()).length).toBe(20)
    expect(await readdir(join(path, 'work'))).toEqual([])
  },
  PROCESS_TIMEOUT_MS,
)

test(
  'a command killed at any moment leaves no lock and nothing wrong, and its work is kept',
  async () => {
    const count = 60
    const names = Array.from({ length: count }, (_, index) => `${index}.txt`)
    const endings: unknown[] = []
    for (const milliseconds of [150, 250, 300, 350, 400]) {
      const child = inAnotherProcess(count, 10)
      const closed = once(child, 'close')
      await pause(milliseconds)
      child.kill('SIGKILL')
      endings.push((await closed)[1])
    }
    expect(endings).toContain('SIGKILL')
    const before = await madeElsewhere()
    expect(before.length).toBeGreaterThan(0)
    expect(new Set(before).size).toBeGreaterThanOrEqual(before.length - 6)
    const { made, texts } = await ask(names)
    expect(texts).toEqual(right(names))
    expect(made.filter((name) => before.includes(name))).toEqual([])
  },
  PROCESS_TIMEOUT_MS,
)

test('inputs are read once, so an edit afterwards changes nothing', async () => {
  const source = join(folder, 'part.py')
  await writeFile(source, 'red')
  const inputs = new InputSnapshot(folder, join(folder, 'copies'))
  const first = await inputs.take(source)
  await writeFile(source, 'blue')
  expect(await inputs.take(source)).toEqual(first)
  expect(first?.name).toBe('part.py')
  expect(await readFile(first?.copy ?? '', 'utf8')).toBe('red')
  await expect(writeFile(first?.copy ?? '', 'blue')).rejects.toThrow()
  expect(await inputs.take(join(folder, 'nothing.py'))).toBeUndefined()
  await expect(inputs.take('/etc/hosts')).rejects.toThrow('outside')
})

test('looking for an input that is not there leaves nothing behind', async () => {
  const inputs = new InputSnapshot(folder, join(folder, 'copies'))
  expect(await inputs.take(join(folder, 'package/module.py'))).toBeUndefined()
  await expect(readdir(join(folder, 'copies'))).rejects.toThrow('ENOENT')
})
