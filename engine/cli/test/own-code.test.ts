import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { codeFromElsewhere } from '../src/own-code'

let place = ''
beforeEach(async () => {
  place = await realpath(await mkdtemp(join(tmpdir(), 'wonderframe-own-')))
  await mkdir(join(place, 'here/engine/core'), { recursive: true })
  await mkdir(join(place, 'elsewhere/engine/core'), { recursive: true })
})
afterEach(() => rm(place, { recursive: true }))

const here = () => join(place, 'here')
const link = async (to: string) => {
  await mkdir(join(here(), 'node_modules/@wonderframe'), { recursive: true })
  await symlink(to, join(here(), 'node_modules/@wonderframe/core'))
}

test('a repository without packages of its own would load them from wherever Node finds them', async () => {
  expect((await codeFromElsewhere(here(), [])).join()).toContain('has no node_modules/@wonderframe of its own')
})

test('every package of ours, and the engine that runs, is in the repository', async () => {
  await link(join(here(), 'engine/core'))
  expect(await codeFromElsewhere(here(), [join(here(), 'engine/core')])).toEqual([])
  expect(await codeFromElsewhere(here(), [join(place, 'elsewhere/engine/core')])).toEqual([
    `${join(place, 'elsewhere/engine/core')} is loaded from ${join(place, 'elsewhere/engine/core')}`,
  ])
})

test('a link to another checkout is named', async () => {
  await link(join(place, 'elsewhere/engine/core'))
  expect(await codeFromElsewhere(here(), [])).toEqual([
    `@wonderframe/core is loaded from ${join(place, 'elsewhere/engine/core')}`,
  ])
})

test('a link to a package that is gone is named, not a crash', async () => {
  await link(join(place, 'gone'))
  expect((await codeFromElsewhere(here(), [])).join()).toContain('@wonderframe/core is loaded from nowhere')
})

test('this checkout runs its own', async () => {
  expect(await codeFromElsewhere(join(import.meta.dirname, '../../..'))).toEqual([])
})
