import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { RenderCache } from '@wonderframe/cache'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { bytesFrom, cacheCommand, sizeOf } from '../src/cache-command'
import { Workspace } from '../src/workspace'

let root: string
let where: Workspace
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wonderframe-caches-'))
  where = new Workspace(root)
})
afterEach(() => rm(root, { recursive: true }))

/** Keeps one thing of this many bytes in a film's cache, and waits, so that the next is used later. */
async function keep(film: string, key: string, bytes: number): Promise<void> {
  const cache = await RenderCache.open(where.cacheOf(film))
  await cache.fill({ name: 'thing', key }, ['it.bin'], (_, into) => cache.publish(into, 'it.bin', 'x'.repeat(bytes)))
  await pause(20)
}

async function said(run: () => Promise<void>): Promise<string[]> {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  try {
    await run()
    return log.mock.calls.map((call) => String(call[0]))
  } finally {
    log.mockRestore()
  }
}

const kept = async (film: string) => readdir(join(where.cacheOf(film), 'entries'))

test('a size is read in powers of ten, and one without its unit is refused', () => {
  expect([bytesFrom('20GB'), bytesFrom('1.5 tb'), bytesFrom('500MB'), bytesFrom('0GB')]).toEqual([2e10, 1.5e12, 5e8, 0])
  for (const wrong of ['20', 'GB', '-1GB', '20 gigabytes', '']) expect(() => bytesFrom(wrong)).toThrow('is not a size')
  expect([sizeOf(0), sizeOf(999), sizeOf(1_500_000), sizeOf(2e10)]).toEqual([
    '0 bytes',
    '999 bytes',
    '1.5 MB',
    '20.0 GB',
  ])
})

test("says what each film's cache holds, a profile's films and films that are gone too", async () => {
  await keep('tea', 'a', 2000)
  await keep('world/sheet', 'a', 3000)
  await mkdir(join(where.cacheOf('tea'), 'stills'), { recursive: true })
  await writeFile(join(where.cacheOf('tea'), 'stills', 'one.png'), 'x'.repeat(500))
  await mkdir(where.cacheOf('not-a-cache'), { recursive: true })

  expect(await said(() => cacheCommand(undefined, undefined, where))).toEqual([
    'tea: 2.0 KB can be made again, and 500 bytes more is kept',
    'world/sheet: 3.0 KB can be made again, and 0 bytes more is kept',
    'in all, 5.0 KB can be made again; wf cache --keep=20GB keeps the most recently used',
  ])

  // A project with a profile's name: the profile's films are still found, and are not counted as the project's.
  await keep('world', 'a', 1000)
  expect(await said(() => cacheCommand(undefined, undefined, where))).toEqual([
    'tea: 2.0 KB can be made again, and 500 bytes more is kept',
    'world: 1.0 KB can be made again, and 0 bytes more is kept',
    'world/sheet: 3.0 KB can be made again, and 0 bytes more is kept',
    'in all, 6.0 KB can be made again; wf cache --keep=20GB keeps the most recently used',
  ])
})

test('keeps what was used last, across every film, and never the stills that a person asked for', async () => {
  await keep('tea', 'oldest', 1000)
  await keep('world/sheet', 'old', 1000)
  await keep('tea', 'new', 1000)
  await mkdir(join(where.cacheOf('tea'), 'stills'), { recursive: true })
  await writeFile(join(where.cacheOf('tea'), 'stills', 'one.png'), 'kept')

  expect(await said(() => cacheCommand(undefined, '1.5KB', where))).toEqual([
    'removed 2, freeing 2.0 KB; 1.0 KB that can be made again is left',
  ])
  expect(await kept('tea')).toEqual(['thing-new'])
  expect(await kept('world/sheet')).toEqual([])
  expect(await readdir(join(where.cacheOf('tea'), 'stills'))).toEqual(['one.png'])
})

test('with a film named, trims only that film', async () => {
  await keep('tea', 'a', 1000)
  await keep('coffee', 'a', 1000)
  await said(() => cacheCommand('tea', '0GB', where))
  expect([await kept('tea'), await kept('coffee')]).toEqual([[], ['thing-a']])
  await expect(cacheCommand('../tea', '0GB', where)).rejects.toThrow('is not a project id')
})
