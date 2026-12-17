import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { RenderCache } from '@wonderframe/cache'
import type { Asset, Drawing, FramesShown, Quality } from '@wonderframe/core'
import { plateName } from '@wonderframe/core'
import { STAGE } from '@wonderframe/standard'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { BlenderLook, BlenderLookSchema, BlenderRenderer } from '../src'

const FILES = {
  'pack/resources/ball/ball.py': 'from engine import geometry\nfrom .knot import tie\n',
  'pack/resources/ball/knot.py': '',
  'pack/resources/ball/seams.png': 'a map',
  'pack/resources/ball/unread.py': '',
  'pack/resources/old-room/room.py': 'from engine import geometry\nfrom assets.shapes.ball import knot\n',
  'half/process.ts': 'starts it',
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
  lamps: { candle: { colour: 'sky' }, '*': null },
}
const BALL = 'shapes/ball'
let copy = ''

const scene = {
  id: 'one',
  name: 'stage',
  cast: {
    stage: { id: 'shapes/old-room', options: {}, surfaces: {}, stand: null },
    ball: { id: 'shapes/ball', options: {}, surfaces: { skin: 'coat' }, stand: null },
  },
  light: 'evening',
  guide: 'lamp',
}

const assetOf = (name: string, file: string, data: string[] = []): Asset => ({
  form: 'blender',
  resource: {
    id: `shapes/${name}`,
    folder: join(copy, 'pack/resources', name),
    definition: { summary: name, licence: 'invented', parts: {}, surfaces: {}, data, forms: { blender: file } },
  },
})
const drawingOf = (plan: object): Drawing => ({
  kind: STAGE,
  plan,
  assets: {
    'shapes/old-room': assetOf('old-room', './room.py'),
    'shapes/ball': assetOf('ball', './ball.py', ['./seams.png']),
  },
})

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
const renderer = (look: object = LOOK, blenderPath = '/bin/echo') =>
  new BlenderRenderer({
    // `echo` stands in for Blender: only its version line is asked for.
    blenderPath,
    root: copy,
    enginePath: join(copy, 'renderer'),
    sourcePath: join(copy, 'half'),
    owners: [{ name: 'shapes', folder: join(copy, 'pack') }],
    look: new BlenderLook('invented', BlenderLookSchema.parse(look), copy),
    cacheFolder: join(copy, 'cache'),
  })

const key = async (shot = scene, quality: Quality = 'final', look?: object) =>
  (await renderer(look).identify('plates', drawingOf(shot), quality)).key
const edit = async (file: string) =>
  writeFile(join(copy, file), `${await readFile(join(copy, file), 'utf8')}\n# touched\n`)

test.each([
  'pack/resources/ball/ball.py',
  'pack/resources/ball/knot.py',
  'pack/resources/ball/seams.png',
  'pack/resources/old-room/room.py',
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
  await writeFile(join(copy, 'pack/resources/ball/windmill.py'), 'from engine import geometry\n')
  await edit('pack/resources/ball/unread.py')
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
  expect(bare.lacks({ ...scene, light: 'dawn', guide: 'arrow', carried: [] })).toEqual([
    'the profile "bare" has no surface "coat"; it has none',
    'the profile "bare" has no light "dawn"; it has evening, midday',
    'the profile "bare" has no guide "arrow"; it has lamp',
  ])
  expect(bare.lacks({ cast: {}, light: null, guide: null, carried: [] })).toEqual([])
  const any = new BlenderLook('any', BlenderLookSchema.parse({ ...rest, surfaces: { '*': { recipe: 'clay' } } }), copy)
  expect(any.lacks({ ...scene, carried: [] })).toEqual([])
  const misspelt = { ...LOOK, surfaces: { coat: { recipe: 'clay', colour: 'rusty' } } }
  expect(() => new BlenderLook('odd', BlenderLookSchema.parse(misspelt), copy).for({ ...scene, carried: [] })).toThrow(
    /no colour "rusty"/,
  )
})

test('a lamp that a thing brings along is as its look says, or as it says of any lamp', async () => {
  const { lamps: _, ...rest } = LOOK
  const carrying = (lamps: object) => {
    const ball = assetOf('ball', './ball.py')
    const definition = { ...ball.resource.definition, lamps: { candle: 'In its middle' } }
    const drawing = drawingOf(scene)
    const assets = { ...drawing.assets, [BALL]: { ...ball, resource: { ...ball.resource, definition } } }
    return renderer({ ...rest, lamps }).identify('plates', { ...drawing, assets }, 'final')
  }
  const keyed = async (lamps: object) => (await carrying(lamps)).key
  const its = await keyed({ candle: { colour: 'sky' }, '*': null })
  expect(await keyed({ candle: { colour: 'sky' }, '*': { colour: 'rust' }, torch: null })).toBe(its)
  const others = [{ candle: { colour: 'rust' }, '*': null }, { '*': null }, { candle: null, '*': { colour: 'sky' } }]
  for (const lamps of others) expect(await keyed(lamps)).not.toBe(its)
  expect(await keyed({ '*': { colour: 'sky' } })).toBe(its)
  await expect(keyed({ torch: { colour: 'sky' } })).rejects.toThrow('has no lamp "candle"; it has torch')
})

test('a definition that promises something else is compared again, and its pictures are not drawn again', async () => {
  const keyOf = async (command: 'plates' | 'survey', parts: Readonly<Record<string, string>>) => {
    const drawing = drawingOf(scene)
    const ball = assetOf('ball', './ball.py', ['./seams.png'])
    const promised = { ...ball, resource: { ...ball.resource, definition: { ...ball.resource.definition, parts } } }
    return (
      await renderer().identify(command, { ...drawing, assets: { ...drawing.assets, [BALL]: promised } }, 'final')
    ).key
  }
  const whole = { whole: 'All of it' }
  expect(await keyOf('survey', { ...whole, seam: 'Its seam' })).not.toBe(await keyOf('survey', whole))
  expect(await keyOf('survey', { whole: 'Said better' })).toBe(await keyOf('survey', whole))
  expect(await keyOf('plates', { ...whole, seam: 'Its seam' })).toBe(await keyOf('plates', whole))
})

test('whether something fits is asked again when anything that could change the answer changes', async () => {
  const level = { height: 0, width: 1, depth: 1, within: 0.1, share: 1 }
  const ball = assetOf('ball', './ball.py')
  const use = { id: BALL, options: { size: 'small' }, surfaces: { skin: 'coat', seam: 'pane' }, fits: 'any/seat' }
  const { definition } = ball.resource
  const keyOf = async (change: object = {}, place: object = {}, promised: object = {}) => {
    const asset = { ...ball, resource: { ...ball.resource, definition: { ...definition, ...promised } } }
    return (await renderer().identifyInspection(asset, { ...use, ...change }, { ...level, ...place })).key
  }
  const before = await keyOf()
  const different = [
    await keyOf({ options: { size: 'large' } }),
    // The look is asked for the same two, so only what wears which is different.
    await keyOf({ surfaces: { skin: 'pane', seam: 'coat' } }),
    await keyOf({}, { width: 2 }),
    await keyOf({}, { depth: 2 }),
    await keyOf({}, {}, { parts: { whole: 'All of it' } }),
    await keyOf({}, {}, { surfaces: { skin: 'Its skin' } }),
  ]
  expect(new Set([before, ...different]).size).toBe(different.length + 1)
  // These change what is asked of the answer, and not the answer.
  expect(await keyOf({ fits: 'any/table' }, { height: 3, within: 1, share: 0 })).toBe(before)
})

test('undoing a change finds the old plates again', async () => {
  const before = await key()
  const file = join(copy, 'pack/resources/ball/ball.py')
  const original = await readFile(file, 'utf8')
  await edit('pack/resources/ball/ball.py')
  await writeFile(file, original)
  expect(await key()).toBe(before)
})

test('drafts and finals never share plates', async () => {
  expect(await key(scene, 'draft')).not.toBe(await key(scene, 'final'))
})

test('what was measured before is found again without measuring, and only for exactly the same thing', async () => {
  const cut = { ...scene, firstKey: -1 }
  const drawing = drawingOf(cut)
  const { kept } = renderer()
  const places = { 'ball.whole': [[0, 1, 2]] }
  const survey = { shot: 'one', seconds: 1, parts: {}, hidden: {} }
  const ways = [
    ['survey', 'plain', 'survey.json', survey, (plan: object) => kept.survey(drawingOf(plan))],
    ['places', 'ball.whole', 'places.json', places, (plan: object) => kept.places(drawingOf(plan), ['ball.whole'])],
  ] as const
  for (const [command, variant, file, contents, find] of ways) {
    expect(await find(cut)).toBeUndefined()
    const { key } = await renderer().identify(command, drawing, variant)
    const cache = await RenderCache.open(join(copy, 'cache'))
    await cache.fill({ name: `one-${command}`, key }, [file], (_, folder) =>
      cache.publish(folder, file, JSON.stringify(contents)),
    )
    expect(await find({ ...cut, fps: 12 })).toBeUndefined()
  }
  expect(await kept.survey(drawing)).toEqual(survey)
  expect(await kept.places(drawing, ['ball.whole'])).toEqual({ firstKey: -1, tracks: places })
  expect(await kept.places(drawing, ['ball.other'])).toBeUndefined()
})

test('a picture is right only while nothing changed, and a final one is shown before a draft', async () => {
  const drawing = drawingOf(scene)
  const draw = async (quality: Quality, ...frames: number[]) => {
    const { key } = await renderer().identify('plates', drawingOf(scene), quality)
    const cache = await RenderCache.open(join(copy, 'cache'))
    await cache.fill({ name: `one-${quality}`, key }, frames.map(plateName), async (missing, folder) => {
      for (const name of missing) await cache.publish(folder, name, `${quality} ${name}`)
    })
  }
  const shown = async () => {
    const { source, standing } = await renderer().kept.pictures(drawing, 3)
    const names = (source.data as FramesShown).shown.map((name) => name ?? '')
    const texts = await Promise.all(names.map(async (name) => name && readFile(source.files[name] ?? '', 'utf8')))
    return { names, said: texts.map((text, frame) => `${standing[frame]} ${text}`) }
  }
  expect((await shown()).said).toEqual(['none ', 'none ', 'none '])
  await draw('draft', 0, 1)
  await draw('final', 1)
  const before = await shown()
  expect(before.said).toEqual(['right draft 0000.png', 'right final 0001.png', 'nearby final 0001.png'])
  await edit('pack/resources/ball/ball.py')
  expect((await shown()).said).toEqual(['old draft 0000.png', 'old final 0001.png', 'old final 0001.png'])
  await draw('draft', 0)
  const after = await shown()
  expect(after.said).toEqual(['right draft 0000.png', 'nearby draft 0000.png', 'nearby draft 0000.png'])
  expect(after.names[0]).not.toBe(before.names[0])
})

test('a version that is right now does not take the place of one that came before it', async () => {
  const drawing = drawingOf(scene)
  // Each version of the ball was drawn for one frame, and the last is the present one.
  for (const frame of [0, 1, 2]) {
    await edit('pack/resources/ball/ball.py')
    const { key } = await renderer().identify('plates', drawingOf(scene), 'draft')
    const cache = await RenderCache.open(join(copy, 'cache'))
    await cache.fill({ name: 'one-draft', key }, [plateName(frame)], (_, folder) =>
      cache.publish(folder, plateName(frame), `version ${frame}`),
    )
  }
  await edit('pack/resources/ball/ball.py')
  const { key } = await renderer().identify('plates', drawingOf(scene), 'draft')
  await (await RenderCache.open(join(copy, 'cache'))).fill({ name: 'one-draft', key }, [], async () => undefined)
  await mkdir(join(copy, 'cache/entries', `one-draft-${key}`))
  const { source } = await renderer().kept.pictures(drawing, 3)
  const shown = (source.data as FramesShown).shown.map((name) => source.files[name ?? ''] ?? '')
  const texts = await Promise.all(shown.map((file) => readFile(file, 'utf8')))
  expect(texts).toEqual(['version 1', 'version 1', 'version 2'])
})

describe('what a lock is told', () => {
  const madeFrom = (look?: object, quality: Quality = 'final', shot: object = scene) =>
    renderer(look).madeFrom(drawingOf(shot), quality)

  test('names every file that draws or measures, and this half of the renderer, by a hash', async () => {
    const { files, tools } = await madeFrom()
    for (const file of [
      'pack/resources/ball/ball.py',
      'pack/resources/ball/knot.py',
      'pack/resources/ball/seams.png',
      'renderer/engine/camera.py',
      'renderer/engine/survey.py',
      'look/look/surfaces/clay.py',
      'half/process.ts',
    ]) {
      const before = files[file]
      expect(before, file).toMatch(/^[0-9a-f]{64}$/)
      await edit(file)
      expect((await madeFrom()).files[file], file).not.toBe(before)
    }
    expect(files).not.toHaveProperty(['look/look/surfaces/glass.py'])
    expect(tools.Blender).toBeTruthy()
  })

  test('tells two builds of one version apart', async () => {
    const build = async (date: string) => {
      const program = join(copy, 'blender.sh')
      await writeFile(program, `#!/bin/sh\necho "Blender 5.3.1\n\tbuild date: ${date}\n\tbuild hash: abc"\n`)
      await chmod(program, 0o755)
      return (await renderer(LOOK, program).madeFrom(drawingOf(scene), 'final')).tools.Blender
    }
    expect(await build('2026-12-08')).toContain('5.3.1, abc, built 2026-12-08')
    expect(await build('2026-12-09')).toContain('built 2026-12-09')
  })

  test('changes with the part of the look that is used, with the quality, and with what a thing promises', async () => {
    const { told } = await madeFrom()
    const { palette } = LOOK
    expect((await madeFrom({ ...LOOK, palette: { ...palette, sky: '#000000' } })).told).toEqual(told)
    expect((await madeFrom({ ...LOOK, palette: { ...palette, rust: '#aa4423' } })).told).not.toEqual(told)
    expect((await madeFrom(LOOK, 'draft')).told).not.toEqual(told)
    const promising = drawingOf(scene)
    const ball = promising.assets[BALL]
    if (!ball || 'from' in ball.resource.definition) throw new Error('there is a ball')
    ball.resource.definition.parts.seam = 'Where it is sewn'
    expect((await renderer().madeFrom(promising, 'final')).told).not.toEqual(told)
  })
})
