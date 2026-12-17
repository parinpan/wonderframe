import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { RenderCache } from '@wonderframe/cache'
import { Catalogue, type FramesShown, plateName, type Quality, type Resource } from '@wonderframe/core'
import { STAGE, type StagePlan } from '@wonderframe/standard'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { BlenderLook, BlenderLookSchema, BlenderRenderer } from '../src'

const FILES = {
  'pack/blender/shapes/__init__.py': '',
  'pack/blender/shapes/ball.py': 'from engine import geometry\n',
  'pack/blender/shapes/room.py': 'from engine import geometry\n',
  'look/look/__init__.py': '',
  'look/look/paint.py': 'from engine.shader import Shader\n',
  'look/look/surfaces/__init__.py': '',
  'look/look/surfaces/clay.py': 'from ..paint import Shader\n',
  'look/look/surfaces/glass.py': '',
  'look/look/lights/__init__.py': '',
  'look/look/lights/candle.py': '',
  'look/look/lights/noon.py': '',
}
const LOOK = {
  recipes: './look',
  palette: { rust: '#aa4422', sky: '#88aaff' },
  grade: { viewTransform: 'AgX', contrast: 'None', shutter: 0, bloomStrength: 0, bloomSize: 0, bloomThreshold: 1 },
  apertureBlades: 0,
  surfaces: { coat: { recipe: 'clay', colour: 'rust' }, pane: { recipe: 'glass', colour: 'sky' } },
  lights: { evening: { recipe: 'candle', power: 4 }, midday: { recipe: 'noon', power: 900 } },
  guides: { lamp: null },
  lamps: null,
}
const catalogue = new Catalogue([] as Resource[])

let copy = ''

const scene = {
  id: 'one',
  name: 'stage',
  set: { id: 'set.room', version: '1.0.0', module: 'shapes.room', options: {}, surfaces: [] },
  cast: { ball: { id: 'thing.ball', version: '1.0.0', module: 'shapes.ball', options: {}, surfaces: ['coat'] } },
  light: 'evening',
  guide: 'lamp',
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
const renderer = (look: object = LOOK) =>
  new BlenderRenderer({
    // `echo` stands in for Blender: only its version line is asked for.
    blenderPath: '/bin/echo',
    root: copy,
    enginePath: join(copy, 'renderer'),
    assets: [{ id: 'shapes', path: join(copy, 'pack') }],
    look: new BlenderLook('invented', BlenderLookSchema.parse(look), copy),
    cacheFolder: join(copy, 'cache'),
  })

const key = async (shot = scene, quality: Quality = 'final', look?: object) =>
  (await renderer(look).identify('plates', shot, catalogue, quality)).key
const edit = async (file: string) =>
  writeFile(join(copy, file), `${await readFile(join(copy, file), 'utf8')}\n# touched\n`)

test.each([
  'pack/blender/shapes/ball.py',
  'pack/blender/shapes/room.py',
  'renderer/engine/camera.py',
  'renderer/engine/rendering.py',
  'look/look/paint.py',
  'look/look/surfaces/clay.py',
  'look/look/lights/candle.py',
])('a change to %s re-renders a shot that uses it', async (file) => {
  const before = await key()
  await edit(file)
  expect(await key()).not.toBe(before)
})

test('a change to something the shot does not use keeps its plates', async () => {
  const before = await key()
  await writeFile(join(copy, 'pack/blender/shapes/windmill.py'), 'from engine import geometry\n')
  await edit('renderer/engine/survey.py')
  await edit('look/look/surfaces/glass.py')
  await edit('look/look/lights/noon.py')
  expect(await key()).toBe(before)
})

test('of a look, only what a shot uses is in its key', async () => {
  const before = await key()
  const { palette, surfaces, lights } = LOOK
  const same = [
    { ...LOOK, palette: { ...palette, sky: '#000000', moss: '#335522' } },
    { ...LOOK, surfaces: { ...surfaces, pane: { recipe: 'clay', colour: 'rust' }, rope: { recipe: 'clay' } } },
    { ...LOOK, lights: { ...lights, midday: { recipe: 'noon', power: 1 } }, guides: { lamp: null, arrow: null } },
  ]
  for (const look of same) expect(await key(scene, 'final', look)).toBe(before)
  const different = [
    { ...LOOK, palette: { ...palette, rust: '#aa4423' } },
    { ...LOOK, surfaces: { ...surfaces, coat: { recipe: 'clay', colour: 'rust', scale: 2 } } },
    { ...LOOK, lights: { ...lights, evening: { recipe: 'candle', power: 5 } } },
    { ...LOOK, apertureBlades: 5 },
  ]
  for (const look of different) expect(await key(scene, 'final', look)).not.toBe(before)
})

test('a look says which surfaces, lights and guides it lacks, all at once', () => {
  const { surfaces: _, ...rest } = LOOK
  const bare = new BlenderLook('bare', BlenderLookSchema.parse({ ...rest, surfaces: {} }), copy)
  expect(bare.lacks({ ...scene, light: 'dawn', guide: 'arrow' })).toEqual([
    'the profile "bare" has no surface "coat"; it has none',
    'the profile "bare" has no light "dawn"; it has evening, midday',
    'the profile "bare" has no guide "arrow"; it has lamp',
  ])
  expect(bare.lacks({ ...scene, cast: {}, light: null, guide: null })).toEqual([])
  const any = new BlenderLook('any', BlenderLookSchema.parse({ ...rest, surfaces: { '*': { recipe: 'clay' } } }), copy)
  expect(any.lacks(scene)).toEqual([])
  const misspelt = { ...LOOK, surfaces: { coat: { recipe: 'clay', colour: 'rusty' } } }
  expect(() => new BlenderLook('odd', BlenderLookSchema.parse(misspelt), copy).for(scene)).toThrow(/no colour "rusty"/)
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

test('a picture is right only while nothing changed, and a final one is shown before a draft', async () => {
  const drawing = { kind: STAGE, plan: scene }
  const draw = async (quality: Quality, ...frames: number[]) => {
    const { key } = await renderer().identify('plates', scene, catalogue, quality)
    const cache = await RenderCache.open(join(copy, 'cache'))
    await cache.fill({ name: `one-${quality}`, key }, frames.map(plateName), async (missing, folder) => {
      for (const name of missing) await cache.publish(folder, name, `${quality} ${name}`)
    })
  }
  const shown = async () => {
    const { source, standing } = await renderer().kept.pictures(drawing, catalogue, 3)
    const names = (source.data as FramesShown).shown.map((name) => name ?? '')
    const texts = await Promise.all(names.map(async (name) => name && readFile(source.files[name] ?? '', 'utf8')))
    return { names, said: texts.map((text, frame) => `${standing[frame]} ${text}`) }
  }
  expect((await shown()).said).toEqual(['none ', 'none ', 'none '])
  await draw('draft', 0, 1)
  await draw('final', 1)
  const before = await shown()
  expect(before.said).toEqual(['right draft 0000.png', 'right final 0001.png', 'nearby final 0001.png'])
  await edit('pack/blender/shapes/ball.py')
  expect((await shown()).said).toEqual(['old draft 0000.png', 'old final 0001.png', 'old final 0001.png'])
  await draw('draft', 0)
  const after = await shown()
  expect(after.said).toEqual(['right draft 0000.png', 'nearby draft 0000.png', 'nearby draft 0000.png'])
  expect(after.names[0]).not.toBe(before.names[0])
})

test('a version that is right now does not take the place of one that came before it', async () => {
  const drawing = { kind: STAGE, plan: scene }
  // Each version of the ball was drawn for one frame, and the last is the present one.
  for (const frame of [0, 1, 2]) {
    await edit('pack/blender/shapes/ball.py')
    const { key } = await renderer().identify('plates', scene, catalogue, 'draft')
    const cache = await RenderCache.open(join(copy, 'cache'))
    await cache.fill({ name: 'one-draft', key }, [plateName(frame)], (_, folder) =>
      cache.publish(folder, plateName(frame), `version ${frame}`),
    )
  }
  await edit('pack/blender/shapes/ball.py')
  const { key } = await renderer().identify('plates', scene, catalogue, 'draft')
  await (await RenderCache.open(join(copy, 'cache'))).fill({ name: 'one-draft', key }, [], async () => undefined)
  await mkdir(join(copy, 'cache/entries', `one-draft-${key}`))
  const { source } = await renderer().kept.pictures(drawing, catalogue, 3)
  const shown = (source.data as FramesShown).shown.map((name) => source.files[name ?? ''] ?? '')
  const texts = await Promise.all(shown.map((file) => readFile(file, 'utf8')))
  expect(texts).toEqual(['version 1', 'version 1', 'version 2'])
})
