import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { importsIn, sourcesOf } from '../src/browser-sources'
import { BESIDE, filmMadeFrom, INSIDE, OUTSIDE } from '../src/made-from'
import { installedTypeface } from '../src/typeface-files'

let root = ''
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'wonderframe-sources-')))
  await write({
    'skin/skin.tsx': `
      // import './in-a-comment'
      import type { Never } from './only-types'
      import { helper } from './helper'
      import '@soft/letters/index.css'
      import core from '@wonderframe/core'
      export { more } from './folder'
      export default async () => import('./later')`,
    'skin/helper.ts': `import {\n  one,\n  two,\n} from 'numbers'\nexport const helper = one + two`,
    'skin/folder/index.ts': `export const more = require`,
    'skin/later.tsx': `import picture from './paper.png'`,
    'skin/paper.png': 'a picture',
    'skin/unused.ts': '',
    'node_modules/numbers/package.json': '{ "name": "numbers", "version": "1.2.3", "main": "./index.js" }',
    'node_modules/numbers/index.js': `require('./not-read')`,
    'node_modules/@soft/letters/package.json': '{ "name": "@soft/letters", "version": "5.0.0" }',
    'node_modules/@soft/letters/index.css':
      "@font-face { font-family: 'Soft Letters'; src: url(./soft.woff2) format('woff2'), url(data:abc); }",
    'node_modules/@soft/letters/soft.woff2': 'letters',
  })
})
afterEach(() => rm(root, { recursive: true }))

async function write(files: Readonly<Record<string, string>>): Promise<void> {
  for (const [name, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), text)
  }
}

const made = () => filmMadeFrom({ root, skin: join(root, 'skin/skin.tsx'), players: [], family: 'Soft Letters' })

test('follows everything that ends up in the page, and nothing else', async () => {
  const { files, packages, typefaces } = await sourcesOf([join(root, 'skin/skin.tsx')])
  expect([...files].map((file) => file.replace(`${root}/`, '')).sort()).toEqual([
    'node_modules/@soft/letters/index.css',
    'node_modules/@soft/letters/soft.woff2',
    'skin/folder/index.ts',
    'skin/helper.ts',
    'skin/later.tsx',
    'skin/paper.png',
    'skin/skin.tsx',
  ])
  expect(packages).toEqual({ numbers: '1.2.3', '@soft/letters': '5.0.0' })
  expect([...typefaces]).toEqual(['Soft Letters'])
})

test.each([
  ["import a from 'x'", ['x']],
  ["import a, { type B, c } from 'x'", ['x']],
  ["import * as a from 'x'", ['x']],
  ["import 'x'", ['x']],
  ["export * from 'x'", ['x']],
  ["import type { A } from 'x'", []],
  ["export type { A } from 'x'", []],
  ["const a = 1\nimport b from 'y'\nexport const c = 'z'", ['y']],
  ["library.import('x')", []],
  ["import {\n  a, // the first\n  b,\n} from 'x'", ['x']],
  ["/** About it. */ import a from 'x'", ['x']],
  ["import(/* a name */ 'x')", ['x']],
  ["const picture = new URL('./p.png', import.meta.url)", ['./p.png']],
  ["const sheet = require('x')", ['x']],
  ["// import a from 'x'\n/* import b from 'y' */", []],
  ["const where = 'https://x.org' // import a from 'y'", []],
  ["new URL('x', somewhere)", []],
])('reads %s', (text, names) => {
  expect(importsIn(text)).toEqual(names)
})

test('an import that is not there is an error, and no gap in what is known', async () => {
  await write({ 'skin/helper.ts': "import './gone'" })
  await expect(made()).rejects.toThrow('which is not there')
  await write({ 'skin/helper.ts': "import 'nobody-has-this'" })
  await expect(made()).rejects.toThrow('"nobody-has-this", which is not installed')
})

test('every file of our own that a final could be made with is hashed, and the rest is named', async () => {
  const src = await realpath(join(import.meta.dirname, '../src'))
  const { files } = await sourcesOf([join(src, 'index.ts')])
  const inside = (await sourcesOf(INSIDE.map((name) => join(src, name)))).files
  const outside = [...files].filter((file) => file.startsWith(`${src}/`) && !inside.has(file))
  expect(outside.map((file) => basename(file)).sort()).toEqual([...OUTSIDE, ...BESIDE].sort())
})

describe('what a film is made from', () => {
  test('changes with every file, and with the version of what others wrote', async () => {
    const before = await made()
    expect(before.files).toHaveProperty(['skin/paper.png'])
    // No file of ours imports React's other half by name, or the one that sets up the browser.
    expect(before.tools).toMatchObject({ numbers: '1.2.3', 'react-dom': expect.any(String) })
    expect(Object.keys(before.files).some((name) => name.endsWith('remotion.config.ts'))).toBe(true)
    for (const file of ['skin/paper.png', 'node_modules/@soft/letters/soft.woff2']) {
      await write({ [file]: 'another' })
      expect((await made()).files[file]).not.toBe(before.files[file])
    }
    await write({ 'node_modules/numbers/package.json': '{ "name": "numbers", "version": "1.2.4" }' })
    expect((await made()).tools.numbers).toBe('1.2.4')
  })

  test('has the files that play sources of other extensions', async () => {
    const player = join(root, 'skin/unused.ts')
    const parts = { root, skin: join(root, 'skin/skin.tsx'), family: 'Soft Letters' }
    expect((await filmMadeFrom({ ...parts, players: [player] })).files).toHaveProperty(['skin/unused.ts'])
  })

  test('has the typeface of the computer, where no skin brings one', async () => {
    const parts = { root, skin: join(root, 'skin/folder/index.ts'), players: [] }
    await expect(filmMadeFrom({ ...parts, family: 'Nobody Drew This' })).rejects.toThrow('is not on this computer')
    const [file = ''] = await installedTypeface('Helvetica Neue').catch(() => [])
    if (file) expect((await filmMadeFrom({ ...parts, family: 'Helvetica Neue' })).files).toHaveProperty([file])
  })
})
