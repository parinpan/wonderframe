import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { ProtectedFiles } from '../src'

const FILES = { 'out/tea/tea.mp4': 'a film', 'projects/tea/plates/0000.png': 'a frame' }
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const list = Object.entries(FILES)
  .map(([name, text]) => `${sha(text)}  ${name}\n`)
  .join('')

let root = ''
const problems = () => new ProtectedFiles(root, join(root, 'projects/tea')).problems()

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wonderframe-protected-'))
  for (const [name, text] of Object.entries(FILES)) {
    await mkdir(join(root, name, '..'), { recursive: true })
    await writeFile(join(root, name), text)
  }
  await writeFile(join(root, 'projects/tea/references.sha256'), list)
  const declaration = { list: 'references.sha256', sha256: sha(list) }
  await writeFile(join(root, 'projects/tea/protected.json'), JSON.stringify(declaration))
})
afterEach(() => rm(root, { recursive: true }))

test('untouched work passes', async () => {
  expect(await problems()).toEqual([])
})

test('an edited file is named', async () => {
  await writeFile(join(root, 'out/tea/tea.mp4'), 'another film')
  expect(await problems()).toEqual(['out/tea/tea.mp4 has changed'])
})

test('a deleted file is as wrong as an edited one', async () => {
  await rm(join(root, 'projects/tea/plates/0000.png'))
  expect(await problems()).toEqual(['projects/tea/plates/0000.png is missing'])
})

test('so is everything, when the folder is gone', async () => {
  await rm(join(root, 'out'), { recursive: true })
  expect(await problems()).toEqual(['out/tea/tea.mp4 is missing'])
})

test('the list cannot be shortened to hide a loss', async () => {
  await writeFile(join(root, 'projects/tea/references.sha256'), list.split('\n')[0] ?? '')
  expect(await problems()).toEqual(['references.sha256 is missing or has been edited'])
})
