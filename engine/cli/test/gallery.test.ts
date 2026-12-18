import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { Project, Renderer, ResourceDefinition, Shot } from '@wonderframe/core'
import { stagePlanOf } from '@wonderframe/standard'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { type DrawPreviews, drawWith, Gallery, GalleryFolder, type Preview, showingFor } from '../src/gallery'
import { ProjectFolder } from '../src/project-folder'
import { ResourceLibrary } from '../src/resource-library'
import { type Picture, Studio } from '../src/studio'
import { makeProject, renderer } from './support/stand-ins'

const STAGING = { framing: 'any', light: 'none' }
const CHOICES = {
  id: 'tea',
  summary: 'An invented film',
  keywords: [],
  profile: 'test',
  format: 'test/square',
  language: 'en',
  renderers: ['stand-in'],
  compositor: 'stand-in',
  narrator: 'someone',
  reviews: ['facts'],
  workflow: 'explainer',
  packs: [],
}
/** A cup with two options, and a saucer that holds it, so that a change to the cup is a change to both. */
const CUP = {
  summary: 'A cup',
  licence: 'invented',
  parts: { whole: 'All of it', handle: 'The handle' },
  options: { glaze: { values: ['white', 'blue'] }, size: { values: ['small', 'large', 'tall'] } },
  surfaces: {},
  forms: { sketch: './cup.txt' },
} satisfies ResourceDefinition
const SAUCER = {
  summary: 'A saucer with a cup on it',
  licence: 'invented',
  parts: { rim: 'Its edge', well: 'Its middle' },
  marks: { well: 'Where the cup stands' },
  surfaces: {},
  contains: { cup: { id: 'tea/cup', options: { glaze: 'white', size: 'small' }, on: 'well' } },
  forms: { sketch: './saucer.txt' },
} satisfies ResourceDefinition
const BLUE = { summary: 'The blue cup', licence: 'invented', from: 'tea/cup', options: { glaze: 'blue' } }

let scratch = ''
let project: Project
let folder: ProjectFolder
beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'wonderframe-gallery-'))
  project = await makeProject(scratch)
  folder = new ProjectFolder('tea', scratch)
  await write('project.json', JSON.stringify(CHOICES))
  for (const [name, definition] of Object.entries({ cup: CUP, saucer: SAUCER, 'blue-cup': BLUE })) {
    await write(`resources/${name}/resource.json`, JSON.stringify(definition))
    await write(`resources/${name}/${name}.txt`, `a ${name}`)
  }
})
afterEach(() => rm(scratch, { recursive: true }))

async function write(name: string, text: string): Promise<void> {
  await mkdir(join(scratch, 'tea', name, '..'), { recursive: true })
  await writeFile(join(scratch, 'tea', name), text)
}

const galleryOf = async (names: Record<string, string> = STAGING) =>
  Gallery.at({ root: scratch, cacheFolder: join(scratch, 'cache') }, project, folder, await showingFor(project, names))

/** Draws each preview as a file that names it, and remembers what it was asked for. */
function drawing(asked: Preview[][] = []): DrawPreviews {
  return async (previews) => {
    asked.push([...previews])
    const made = new Map<string, Picture>()
    for (const { id, resource } of previews) {
      const file = join(scratch, `${id}.png`)
      await writeFile(file, resource)
      made.set(id, { file, problems: resource === 'tea/kettle' ? ['the kettle is out of frame'] : [] })
    }
    return made
  }
}

const labelled = (previews: readonly Preview[]) =>
  previews.map(({ resource, options, part }) => [resource, ...Object.values(options), part].join(' ')).sort()

test('every combination of options a film may still choose, and the whole, or each part where there is none', async () => {
  const { previews, wrong } = await (await galleryOf()).plan(['tea'])
  expect(wrong).toEqual([])
  expect(labelled(previews)).toEqual(
    [
      ...['small', 'large', 'tall'].flatMap((size) => [`tea/cup white ${size} whole`, `tea/cup blue ${size} whole`]),
      // Dressed in blue, which leaves only its size to choose.
      ...['small', 'large', 'tall'].map((size) => `tea/blue-cup ${size} whole`),
      'tea/kettle whole',
      'tea/saucer rim',
      'tea/saucer well',
    ].sort(),
  )
  // Names that a shot can carry, and the same each time.
  expect(new Set(previews.map(({ id }) => id)).size).toBe(previews.length)
  expect(previews.every(({ id }) => /^p-[0-9a-f]{16}$/.test(id))).toBe(true)
  expect((await (await galleryOf()).plan(['tea'])).previews).toEqual(previews)
  await expect((await galleryOf()).plan(['coffee'])).rejects.toThrow('uses no coffee; it uses tea')
})

test('draws what changed and its dependents, and nothing when nothing did', async () => {
  const asked: Preview[][] = []
  const first = await (await galleryOf()).update([], drawing(asked))
  expect(first).toMatchObject({ drawn: 12, unchanged: 0, failed: 0 })
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 0, unchanged: 12 })
  expect(asked).toHaveLength(1)

  // Written again, the same: nothing changed.
  await write('resources/kettle/kettle.txt', 'a kettle')
  await utimes(join(scratch, 'tea/resources/kettle/kettle.txt'), new Date(), new Date(Date.now() + 5000))
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 0 })

  await write('resources/cup/cup.txt', 'a taller cup')
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 11, unchanged: 1 })
  const redrawn = new Set(asked.at(-1)?.map(({ resource }) => resource))
  expect(redrawn).toEqual(new Set(['tea/cup', 'tea/blue-cup', 'tea/saucer']))

  // Where the film first shows the kettle, its lid begins off, and so it does alone.
  const production = JSON.parse(await readFile(join(scratch, 'tea/production.json'), 'utf8'))
  production.shots[0].begin = { 'kettle.lid': 'off' }
  await write('production.json', JSON.stringify(production))
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 1 })
  expect(asked.at(-1)?.map(({ resource, shot }) => [resource, shot.begin])).toEqual([
    ['tea/kettle', { 'alone.lid': 'off' }],
  ])

  // How a thing alone is shown is part of every preview.
  expect(await (await galleryOf({ ...STAGING, framing: 'wide' })).update([], drawing(asked))).toMatchObject({
    drawn: 12,
  })
})

test('one that draws with another is drawn again when that one changes, even when each uses the other', async () => {
  const cutlery = (other: string) => ({ ...CUP, options: {}, parts: { whole: 'All of it' }, uses: [`tea/${other}`] })
  for (const [name, other] of [
    ['spoon', 'fork'],
    ['fork', 'spoon'],
  ] as const) {
    await write(`resources/${name}/resource.json`, JSON.stringify(cutlery(other)))
    await write(`resources/${name}/cup.txt`, `a ${name}`)
  }
  const asked: Preview[][] = []
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 14, failed: 0 })
  await write('resources/fork/cup.txt', 'a bent fork')
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 2, unchanged: 12 })
  expect(new Set(asked.at(-1)?.map(({ resource }) => resource))).toEqual(new Set(['tea/fork', 'tea/spoon']))
  await write('resources/cup/cup.txt', 'a taller cup')
  await (await galleryOf()).update([], drawing(asked))
  expect(asked.at(-1)?.some(({ resource }) => resource === 'tea/spoon')).toBe(false)
})

test('a change to what every preview is drawn with draws them all again', async () => {
  const tools = join(scratch, 'tools')
  await mkdir(join(tools, 'resources'), { recursive: true })
  await writeFile(join(tools, 'draw.ts'), 'one way')
  await writeFile(join(tools, 'resources', 'elsewhere.txt'), 'weighed with its resource')
  project = { ...project, packages: [{ name: 'tools', version: '1.0.0', folder: tools, because: 'it draws' }] }
  await writeFile(join(scratch, 'package-lock.json'), '{}')
  const asked: Preview[][] = []
  const again = async () => (await (await galleryOf()).update([], drawing(asked))).drawn
  expect(await again()).toBe(12)
  // Only the resource itself weighs what is in its folder.
  await writeFile(join(tools, 'resources', 'elsewhere.txt'), 'changed')
  expect(await again()).toBe(0)
  await writeFile(join(tools, 'draw.ts'), 'another way')
  expect(await again()).toBe(12)
  await writeFile(join(scratch, 'package-lock.json'), '{ "lockfileVersion": 3 }')
  expect(await again()).toBe(12)
  await write('project.json', JSON.stringify({ ...CHOICES, format: 'test/wide' }))
  expect(await again()).toBe(12)
  // But not to what no picture depends on.
  await write('project.json', JSON.stringify({ ...CHOICES, format: 'test/wide', workflow: 'another' }))
  expect(await again()).toBe(0)
})

test('one page, whose pictures load as it is scrolled, and no picture that nothing shows', async () => {
  const { page } = await (await galleryOf()).update([], drawing())
  const html = await readFile(page, 'utf8')
  expect(html.match(/<img loading="lazy"/g)).toHaveLength(12)
  // Shaped as the film's frame, so that a wide film's pictures are not cut to a tall one's.
  expect(html).toContain(`aspect-ratio: ${project.format.width} / ${project.format.height};`)
  expect(html).not.toContain('9 / 16')
  expect(html).toContain('<h3>tea/kitchen</h3>')
  expect(html).toContain('It has no part to point a camera at.')
  expect(html).toContain('glaze blue · size tall · whole')
  expect(html).toContain('<p class="note">the kettle is out of frame</p>')

  await rm(join(scratch, 'tea/resources/saucer'), { recursive: true })
  await (await galleryOf()).update([], drawing())
  expect(await readdir(join(page, '../pictures'))).toHaveLength(10)
})

test('one that cannot be drawn is named on the page, stops no other, and is tried again', async () => {
  const asked: Preview[][] = []
  const failing: DrawPreviews = async (previews) => {
    const made = await drawing(asked)(previews.filter(({ resource }) => resource !== 'tea/kettle'))
    return new Map([
      ...made,
      ...previews.flatMap(({ id, resource }) =>
        resource === 'tea/kettle' ? [[id, new Error('the kettle is cracked')] as const] : [],
      ),
    ])
  }
  const result = await (await galleryOf()).update([], failing)
  expect(result).toMatchObject({ drawn: 11, failed: 1 })
  expect(await readFile(result.page, 'utf8')).toContain('the kettle is cracked')
  expect(await (await galleryOf()).update([], drawing(asked))).toMatchObject({ drawn: 1, failed: 0 })

  // One that is asked for and not given back is a failure too, and keeps no old picture.
  await write('resources/kettle/kettle.txt', 'a dented kettle')
  const forgetful: DrawPreviews = async (previews) =>
    drawing(asked)(previews.filter(({ resource }) => resource !== 'tea/kettle'))
  const forgotten = await (await galleryOf()).update([], forgetful)
  expect(forgotten).toMatchObject({ drawn: 0, failed: 1 })
  expect(await readFile(forgotten.page, 'utf8')).toContain('it was asked for, and not drawn')
})

test('two at once: the second waits, and then finds nothing left to draw', async () => {
  let calls = 0
  const slow: DrawPreviews = async (previews) => {
    calls += 1
    await pause(100)
    return drawing()(previews)
  }
  const both = await Promise.all([(await galleryOf()).update([], slow), (await galleryOf()).update([], slow)])
  expect(calls).toBe(1)
  expect(both.map(({ drawn }) => drawn).sort()).toEqual([0, 12])
  const made = JSON.parse(await readFile(join(both[0].page, '../made.json'), 'utf8'))
  const pictures = Object.values(made.previews as Record<string, { picture: string }>).map(({ picture }) => picture)
  expect((await readdir(join(both[0].page, '../pictures'))).sort()).toEqual(
    pictures.map((picture) => picture.replace('pictures/', '')).sort(),
  )
})

test('a preview is a shot of the thing alone, in a film that keeps its own resources but not its voice or reviews', async () => {
  const gallery = await galleryOf()
  const [preview] = (await gallery.plan(['tea'])).previews.filter(({ part }) => part === 'rim')
  if (!preview) throw new Error('no preview of the rim')
  const { shot } = preview
  const film = new GalleryFolder(folder, [shot])
  expect(await film.production()).toEqual({ id: 'tea', shots: [shot] })
  expect(await film.words()).toEqual({})
  const choices = await film.choices()
  expect(choices).toMatchObject({ narrator: null, reviews: [], renderers: ['stand-in'] })
  expect(choices).not.toHaveProperty('workflow')
  expect(film.path).toBe(folder.path)
  expect(shot.layers).toEqual([
    {
      kind: 'stage',
      name: 'alone',
      set: { id: 'tea/saucer', options: {} },
      cast: {},
      camera: { on: 'alone.rim', framing: 'any' },
      light: 'none',
      lightFor: 'alone.rim',
      guide: 'none',
      creep: 'none',
    },
  ])
  expect(shot).not.toHaveProperty('begin')
  expect((await new ResourceLibrary(project.owners).load(['tea/saucer'])).missing).toEqual([])
})

test("drawn by the film's own studio, one still from the middle of each shot", async () => {
  const gallery = await galleryOf()
  const studioOf = (shots: readonly Shot[]) =>
    new Studio(new GalleryFolder(folder, shots), project, {
      root: scratch,
      cacheFolder: join(scratch, 'cache'),
      outputFolder: join(scratch, 'out'),
    })
  const draw = drawWith((shots) => studioOf(shots).pictures('draft', join(scratch, 'pictures')))
  await mkdir(join(scratch, 'pictures'))
  const result = await gallery.update(['tea'], draw)
  expect(result).toMatchObject({ drawn: 12, failed: 0 })
  expect(await readdir(join(result.page, '../pictures'))).toHaveLength(12)
  const made = JSON.parse(await readFile(join(result.page, '../made.json'), 'utf8'))
  expect(Object.values(made.previews as Record<string, { why: string[] }>).every(({ why }) => why.length === 0)).toBe(
    true,
  )

  // What the checks find is told with its picture, which is drawn even so.
  const seen = renderer()
  const covering: Renderer = {
    ...seen,
    start: (setting) => {
      const session = seen.start(setting)
      return {
        ...session,
        survey: async (drawing, options) => {
          const told = await session.survey(drawing, options)
          const { durationInFrames } = stagePlanOf(drawing)
          const parts = ['alone.whole', 'alone.rim', 'alone.well']
          const where = Array.from({ length: durationInFrames }, (): [number, number, number, number] => [
            300, 300, 700, 700,
          ])
          return {
            ...told,
            parts: Object.fromEntries(parts.map((part) => [part, where])),
            hidden: Object.fromEntries(parts.map((part) => [part, [[0, 1] as [number, number]]])),
          }
        },
      }
    },
  }
  project = { ...project, renderers: [{ name: 'stand-in', part: covering }] }
  await rm(join(scratch, 'cache'), { recursive: true })
  const covered = await (await galleryOf()).update(['tea'], draw)
  expect(covered).toMatchObject({ drawn: 12, failed: 0 })
  const notes = JSON.parse(await readFile(join(covered.page, '../made.json'), 'utf8'))
  const why = Object.values(notes.previews as Record<string, { why: string[] }>).map((each) => each.why)
  expect(why.every((each) => each.length === 1 && each[0]?.includes('hidden while it is the subject'))).toBe(true)
  expect(await readFile(covered.page, 'utf8')).toContain('% hidden while it is the subject [subject-hidden]</p>')

  // But what cannot be drawn at all is not drawn.
  const odd = await (await galleryOf({ framing: 'nope', light: 'none' })).update(['tea'], draw)
  expect(odd).toMatchObject({ drawn: 0, failed: 12 })
})

test('a refusal that names some sets them aside, and the rest are drawn together; one that names none, each alone', async () => {
  const { previews } = await (await galleryOf()).plan(['tea'])
  const kettle = previews.find(({ resource }) => resource === 'tea/kettle')?.id ?? ''
  const calls: number[] = []
  const draw = (named: boolean) =>
    drawWith(async (shots) => {
      calls.push(shots.length)
      if (shots.some(({ id }) => id === kettle)) {
        throw new Error(
          named
            ? `tea cannot be made yet:\n  ${kettle}: the lid is lost\n  ${kettle}: so is the spout`
            : 'Blender stopped',
        )
      }
      return new Map(shots.map(({ id }) => [id, { file: `${id}.png`, problems: [] }]))
    })
  const named = await draw(true)(previews)
  expect(calls).toEqual([12, 11])
  expect(named.get(kettle)).toEqual(new Error('the lid is lost\nso is the spout'))
  expect([...named.values()].filter((each) => !(each instanceof Error))).toHaveLength(11)

  calls.length = 0
  const unnamed = await draw(false)(previews)
  expect(calls).toEqual([12, ...Array(12).fill(1)])
  expect(unnamed.get(kettle)).toEqual(new Error('Blender stopped'))
})

test('the person names how things are shown, in the words of the kind of layer that shows them', async () => {
  await expect(showingFor(project, { framing: 'any' })).rejects.toThrow(
    'no light; say how each thing is shown: framing=<name> light=<name>',
  )
  await expect(showingFor(project, { framing: 'any', light: 'none', lens: 'long' })).rejects.toThrow(
    'nothing called lens',
  )
  await expect(showingFor(project, { ...STAGING, layer: 'picture' })).rejects.toThrow(
    'no kind of layer here called "picture"',
  )
  expect((await showingFor(project, { FRAMING: 'any', Light: 'none' })).names).toEqual({
    Framing: 'any',
    Light: 'none',
  })
})
