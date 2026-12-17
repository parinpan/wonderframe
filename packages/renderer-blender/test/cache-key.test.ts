import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Catalogue, CatalogueSchema, type Profile, type ScenePlan } from '@wonderframe/core/production'
import { nightWorkshop } from '@wonderframe/profile-night-workshop'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { BlenderRenderer, type QualityName } from '../src'

const root = resolve(import.meta.dirname, '../../..')
let copy = ''
let renderer: BlenderRenderer
let catalogue: Catalogue

const scene = {
  id: 'one',
  set: { id: 'set.workshop', version: '2.0.0', module: 'library.set.workshop', options: {} },
  cast: { lock: { id: 'instrument.padlock', version: '1.0.0', module: 'library.instrument.padlock', options: {} } },
} as unknown as ScenePlan

beforeEach(async () => {
  copy = await mkdtemp(join(tmpdir(), 'wonderframe-key-'))
  const folders: string[] = []
  for (const name of ['renderer-blender', 'library', 'profile-night-workshop']) {
    await cp(join(root, 'packages', name, 'blender'), join(copy, name), { recursive: true })
    folders.push(join(copy, name))
  }
  const [enginePath = '', ...extensionPaths] = folders
  // `echo` stands in for Blender: only its version line is asked for.
  renderer = new BlenderRenderer(
    { blenderPath: '/bin/echo', root: copy, enginePath, extensionPaths, cacheFolder: copy },
    nightWorkshop as Profile,
  )
  catalogue = new Catalogue(
    CatalogueSchema.parse(JSON.parse(await readFile(join(root, 'packages/library/catalogue.json'), 'utf8'))),
  )
})
afterEach(() => rm(copy, { recursive: true }))

const key = async (shot = scene, quality: QualityName = 'final') =>
  (await renderer.identify('plates', shot, catalogue, quality)).key
const edit = async (file: string) =>
  writeFile(join(copy, file), `${await readFile(join(copy, file), 'utf8')}\n# touched\n`)

test.each([
  'library/library/instrument/padlock.py',
  'library/library/set/workshop.py',
  'renderer-blender/engine/motion.py',
  'renderer-blender/engine/rendering.py',
  'profile-night-workshop/night_workshop/materials.py',
])('a change to %s re-renders a shot that uses it', async (file) => {
  const before = await key()
  await edit(file)
  expect(await key()).not.toBe(before)
})

test('a change to something the shot does not use keeps its plates', async () => {
  const before = await key()
  await writeFile(join(copy, 'library/library/instrument/windmill.py'), 'from engine import geometry\n')
  await edit('renderer-blender/engine/survey.py')
  expect(await key()).toBe(before)
})

test('undoing a change finds the old plates again', async () => {
  const before = await key()
  const file = join(copy, 'library/library/instrument/padlock.py')
  const original = await readFile(file, 'utf8')
  await edit('library/library/instrument/padlock.py')
  await writeFile(file, original)
  expect(await key()).toBe(before)
})

test('drafts and finals never share plates', async () => {
  expect(await key(scene, 'draft')).not.toBe(await key(scene, 'final'))
})
