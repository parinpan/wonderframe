import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { linkOrCopy, WorkFolder } from '../src'
import { ProcessLock } from '../src/process-lock'

const { refusesLinks } = vi.hoisted(() => ({ refusesLinks: { now: false } }))
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  const link: typeof real.link = (from, to) =>
    refusesLinks.now
      ? Promise.reject(Object.assign(new Error('no links here'), { code: 'ENOTSUP' }))
      : real.link(from, to)
  return { ...real, link }
})

const TWO_DAYS_AGO = new Date(Date.now() - 2 * 86_400_000)

let parent: string
beforeEach(async () => {
  parent = await mkdtemp(join(tmpdir(), 'wonderframe-work-'))
})
afterEach(() => rm(parent, { recursive: true }))

const age = (name: string) => utimes(join(parent, name), TWO_DAYS_AGO, TWO_DAYS_AGO)

test('only folders that are old and that nobody holds are swept away', async () => {
  for (const name of ['old', 'old-but-in-use', 'recent']) await mkdir(join(parent, name))
  const owner = ProcessLock.try(join(parent, 'old-but-in-use', 'owner.lock'))
  await age('old')
  await age('old-but-in-use')
  const { path } = await WorkFolder.create(parent)
  const left = (await readdir(parent)).filter((name) => join(parent, name) !== path)
  expect(left.sort()).toEqual(['old-but-in-use', 'recent'])
  owner?.release()
})

test('a file that Finder or a memory stick left among them stops nobody', async () => {
  await writeFile(join(parent, '.DS_Store'), 'not a folder')
  await age('.DS_Store')
  await expect(WorkFolder.create(parent)).resolves.toBeDefined()
})

test('a disk without links gets copies', async () => {
  await writeFile(join(parent, 'one'), 'the same')
  refusesLinks.now = true
  try {
    await linkOrCopy(join(parent, 'one'), join(parent, 'two'))
    await expect(linkOrCopy(join(parent, 'none'), join(parent, 'three'))).rejects.toThrow('ENOENT')
  } finally {
    refusesLinks.now = false
  }
  expect(await readFile(join(parent, 'two'), 'utf8')).toBe('the same')
})
