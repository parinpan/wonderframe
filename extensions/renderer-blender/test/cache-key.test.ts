import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { RenderCache } from '@wonderframe/cache'
import { Catalogue, type Quality, type Resource } from '@wonderframe/core'
import { STAGE, type StagePlan } from '@wonderframe/standard'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { BlenderRenderer } from '../src'

const FILES = {
  'pack/blender/shapes/__init__.py': '',
  'pack/blender/shapes/ball.py': 'from engine import geometry\n',
  'pack/blender/shapes/room.py': 'from engine import geometry\n',
  'look/a_look/__init__.py': 'from .look import Look\n',
  'look/a_look/look.py': 'from . import paint\n',
  'look/a_look/paint.py': 'from engine.shader import Shader\n',
}
const catalogue = new Catalogue([] as Resource[])

let copy = ''

const scene = {
  id: 'one',
  name: 'stage',
  set: { id: 'set.room', version: '1.0.0', module: 'shapes.room', options: {} },
  cast: { ball: { id: 'thing.ball', version: '1.0.0', module: 'shapes.ball', options: {} } },
} as unknown as StagePlan

beforeEach(async () => {
  copy = await mkdtemp(join(tmpdir(), 'wonderframe-key-'))
  await cp(join(import.meta.dirname, '../blender'), join(copy, 'renderer'), { recursive: true })
  for (const [name, text] of Object.entries(FILES)) {
    await mkdir(dirname(join(copy, name)), { recursive: true })
    await writeFile(join(copy, name), text)
  }
})
afterEach(() => rm(copy, { recursive: true }))

/** A new one each time, as each command has: within one command, nothing it has read can change. */
const renderer = () =>
  new BlenderRenderer({
    // `echo` stands in for Blender: only its version line is asked for.
    blenderPath: '/bin/echo',
    root: copy,
    enginePath: join(copy, 'renderer'),
    assets: [{ id: 'shapes', path: join(copy, 'pack') }],
    look: { path: join(copy, 'look'), package: 'a_look' },
    cacheFolder: join(copy, 'cache'),
  })

const key = async (shot = scene, quality: Quality = 'final') =>
  (await renderer().identify('plates', shot, catalogue, quality)).key
const edit = async (file: string) =>
  writeFile(join(copy, file), `${await readFile(join(copy, file), 'utf8')}\n# touched\n`)

test.each([
  'pack/blender/shapes/ball.py',
  'pack/blender/shapes/room.py',
  'renderer/engine/camera.py',
  'renderer/engine/rendering.py',
  'look/a_look/paint.py',
])('a change to %s re-renders a shot that uses it', async (file) => {
  const before = await key()
  await edit(file)
  expect(await key()).not.toBe(before)
})

test('a change to something the shot does not use keeps its plates', async () => {
  const before = await key()
  await writeFile(join(copy, 'pack/blender/shapes/windmill.py'), 'from engine import geometry\n')
  await edit('renderer/engine/survey.py')
  expect(await key()).toBe(before)
})

test('undoing a change finds the old plates again', async () => {
  const before = await key()
  const file = join(copy, 'pack/blender/shapes/ball.py')
  const original = await readFile(file, 'utf8')
  await edit('pack/blender/shapes/ball.py')
  await writeFile(file, original)
  expect(await key()).toBe(before)
})

test('drafts and finals never share plates', async () => {
  expect(await key(scene, 'draft')).not.toBe(await key(scene, 'final'))
})

test('what was measured before is found again without measuring, and only for exactly the same thing', async () => {
  const cut = { ...scene, firstKey: -1 }
  const drawing = { kind: STAGE, plan: cut }
  const { kept } = renderer()
  const places = { 'ball.whole': [[0, 1, 2]] }
  const survey = { shot: 'one', seconds: 1, anchors: {}, hidden: {} }
  const ways = [
    ['survey', 'plain', 'survey.json', survey, (plan: object) => kept.survey({ kind: STAGE, plan }, catalogue)],
    [
      'places',
      'ball.whole',
      'places.json',
      places,
      (plan: object) => kept.places({ kind: STAGE, plan }, catalogue, ['ball.whole']),
    ],
  ] as const
  for (const [command, variant, file, contents, find] of ways) {
    expect(await find(cut)).toBeUndefined()
    const { key } = await renderer().identify(command, cut, catalogue, variant)
    const cache = await RenderCache.open(join(copy, 'cache'))
    await cache.fill({ name: `one-${command}`, key }, [file], (_, folder) =>
      cache.publish(folder, file, JSON.stringify(contents)),
    )
    expect(await find({ ...cut, fps: 12 })).toBeUndefined()
  }
  expect(await kept.survey(drawing, catalogue)).toEqual(survey)
  expect(await kept.places(drawing, catalogue, ['ball.whole'])).toEqual({ firstKey: -1, tracks: places })
  expect(await kept.places(drawing, catalogue, ['ball.other'])).toBeUndefined()
})
