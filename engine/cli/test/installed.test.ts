import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { Installed, ProjectFolder, Workspace } from '../src'
import { runCommand } from '../src/commands'
import { FORMAT, PROFILE } from './support/stand-ins'

/* A workspace on disk with invented parts, because finding them by name is what is being tested. */

const CHOICES = {
  id: 'black-tea',
  summary: 'Tea',
  keywords: [],
  profile: 'plain-tea',
  format: 'round/small',
  language: 'en',
  renderers: ['steam'],
  compositor: 'steam',
  narrator: null,
  reviews: ['taste'],
  packs: ['cups'],
}
const { id: _, ...SMALL } = FORMAT
const part = (name: string, source: string, more: object = {}) => ({
  [`${name}/package.json`]: JSON.stringify({ name, type: 'module', exports: './index.ts', ...more }),
  [`${name}/index.ts`]: source,
})
const verbs = { verbs: { pour: './pour.ts' }, phrases: './phrases.json' }
const SIP = { summary: 'Sips', blanks: {}, steps: [{ actions: [{ verb: 'cups/pour' }] }] }
/** Anyone who loads this file is told so. */
const LOUD = "throw new Error('loaded without being used')"

const FILES: Readonly<Record<string, string>> = {
  ...part('engine/standard', '', { wonderframe: { curves: { settle: './settle.ts' } } }),
  ...part('extensions/renderer-steam', "export default { id: 'steam', start() {} }"),
  ...part('extensions/compositor-steam', "export default { id: 'steam', start() {} }"),
  ...part('extensions/review-taste', "export default { id: 'taste', examine() {} }"),
  ...part('extensions/review-old', 'export default () => []'),
  ...part('extensions/review-shy', 'export const taste = 1'),
  ...part('extensions/pack-cups', LOUD, { wonderframe: verbs }),
  'extensions/pack-cups/pour.ts': LOUD,
  'extensions/pack-cups/phrases.json': JSON.stringify({ sip: SIP }),
  'extensions/formats-round/package.json': '{}',
  'extensions/formats-round/small.json': JSON.stringify(SMALL),
  'profiles/plain-tea/package.json': '{}',
  'profiles/plain-tea/profile.json': JSON.stringify({ ...PROFILE, id: 'plain-tea' }),
  'profiles/rich-tea/package.json': JSON.stringify({ wonderframe: { verbs: { dunk: './dunk.ts' } } }),
  'profiles/rich-tea/profile.json': JSON.stringify({ ...PROFILE, id: 'rich-tea' }),
  'profiles/README.md': 'Looks',
  'projects/black-tea/project.json': JSON.stringify(CHOICES),
}

let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wonderframe-installed-'))
  for (const [name, text] of Object.entries(FILES)) await write(name, text)
})
afterEach(() => rm(root, { recursive: true }))

async function write(name: string, text: string): Promise<void> {
  await mkdir(dirname(join(root, name)), { recursive: true })
  await writeFile(join(root, name), text)
}
const choose = (choices: object) => write('projects/black-tea/project.json', JSON.stringify({ ...CHOICES, ...choices }))
const open = (profile?: string) => {
  const where = new Workspace(root)
  return new Installed(where).open(new ProjectFolder('black-tea', where.projects), profile)
}

describe('a name is found', () => {
  test('as a folder, and nothing is loaded that is not used', async () => {
    const { renderers, compositor, reviews, profile, format, owners, library } = await open()
    expect([renderers[0]?.part.id, compositor.id, reviews.map(({ id }) => id), profile.id]).toEqual([
      'steam',
      'steam',
      ['taste'],
      'plain-tea',
    ])
    expect(format).toEqual({ id: 'round/small', ...SMALL })
    expect(owners).toEqual([
      { name: 'plain-tea', folder: join(root, 'profiles/plain-tea') },
      { name: 'cups', folder: join(root, 'extensions/pack-cups') },
      { name: 'black-tea', folder: join(root, 'projects/black-tea') },
    ])
    expect(library.names).toEqual(['cups/pour', 'cups/sip'])
    await expect(library.verb('cups/pour')).rejects.toThrow('loaded without being used')
  })

  test('with the packs that a pack is built on, however deep, each once', async () => {
    const needs = (...packs: string[]) =>
      JSON.stringify({ dependencies: Object.fromEntries(packs.map((pack) => [`@wonderframe/pack-${pack}`, '*'])) })
    await write('extensions/pack-cups/package.json', needs('saucers', 'glaze'))
    await write('extensions/pack-saucers/package.json', needs('glaze'))
    await write('extensions/pack-glaze/package.json', needs())
    const names = (await open()).owners.map(({ name }) => name)
    expect(names.toSorted()).toEqual(['black-tea', 'cups', 'glaze', 'plain-tea', 'saucers'])
    const { packages } = await open()
    const because = Object.fromEntries(packages.map(({ name, because: why }) => [name, why]))
    expect(because).toMatchObject({
      'pack-cups': "the film's pack",
      'pack-saucers': 'pack-cups is built on it',
      'plain-tea': "the film's profile",
    })
  })

  test('another profile may be tried without touching the project', async () => {
    const { profile, library } = await open('rich-tea')
    expect(profile.id).toBe('rich-tea')
    expect(library.names).toContain('rich-tea/dunk')
    expect((await open()).library.names).not.toContain('rich-tea/dunk')
  })
})

test('a film of a profile keeps its pictures and its films apart from a project of the same name', async () => {
  const places = '({ cacheFolder, outputFolder }) { throw new Error([cacheFolder, outputFolder].join()) }'
  for (const [name, text] of Object.entries(
    part('extensions/narrator-loud', `export default { id: 'loud', start${places} }`),
  ))
    await write(name, text)
  await write('extensions/compositor-steam/index.ts', "export default { id: 'steam', plays: [], start() {} }")
  const film = {
    'project.json': { ...CHOICES, narrator: 'loud' },
    'production.json': { id: 'black-tea', shots: [{ id: 'one', layers: [], seconds: 1, beats: [] }] },
    'words/en.json': {},
  }
  for (const [name, data] of Object.entries(film)) {
    await write(`projects/black-tea/${name}`, JSON.stringify(data))
    await write(`profiles/rich-tea/films/black-tea/${name}`, JSON.stringify(data))
  }
  for (const id of ['black-tea', 'rich-tea/black-tea']) {
    const kept = [join(root, '.wonderframe', id), join(root, 'out', id)].join()
    const options = { calibrate: false, record: false, jobs: false }
    await expect(runCommand(['narrate', id], options, new Workspace(root))).rejects.toThrow(new Error(kept))
  }
})

describe('a name that leads nowhere is refused', () => {
  test.each([
    [{ renderers: ['smoke'] }, 'there is no renderer called "smoke"; there is steam'],
    [{ renderers: ['../review-taste'] }, 'there is no renderer called "../review-taste"'],
    [{ profile: 'strong' }, 'there is no profile called "strong"; there is plain-tea, rich-tea'],
    [{ format: 'round/huge' }, 'there is no format called "round/huge"; round has small'],
    [{ format: 'square/small' }, 'there is no package of formats called "square"; there is round'],
    [{ format: 'small' }, 'use package/format'],
    [{ packs: ['mugs'] }, 'there is no pack called "mugs"; there is cups'],
    [{ language: '../../other/words/en' }, 'use a language'],
    [{ id: 'green-tea' }, 'calls itself "green-tea"'],
  ])('%o', async (choices, complaint) => {
    await choose(choices)
    await expect(open()).rejects.toThrow(complaint)
  })

  test('so is a part that cannot do its work', async () => {
    await choose({ reviews: ['old'] })
    await expect(open()).rejects.toThrow('must export by default an object that can "examine"')
    await choose({ reviews: ['shy'] })
    await expect(open()).rejects.toThrow('exports nothing by default')
  })

  test('a choice made twice is refused, because one of them would be lost', async () => {
    const twice = JSON.stringify(CHOICES).replace('{', '{"profile":"rich-tea",')
    await write('projects/black-tea/project.json', twice)
    await expect(open()).rejects.toThrow('says "profile" twice in one place')
  })
})

describe('what a film overrides', () => {
  const slower = { profile: 'plain-tea', path: 'pacing.tailSeconds', value: 3, why: 'the last sip is a long one' }

  test('changes its own copy of one profile, and is left alone in any other', async () => {
    await choose({ overrides: [slower, { ...slower, path: 'layers.stage.framings.any.fill', value: 0.5 }] })
    const { profile, notes } = await open()
    expect(profile.pacing).toEqual({ ...PROFILE.pacing, tailSeconds: 3 })
    expect(profile.layers).toMatchObject({ stage: { framings: { any: { fill: 0.5, focal: 50 } } } })
    expect(notes).toEqual([])
    const elsewhere = await open('rich-tea')
    expect(elsewhere.profile.pacing).toEqual(PROFILE.pacing)
    expect(elsewhere.notes).toHaveLength(2)
    expect(elsewhere.notes[0]).toContain('"pacing.tailSeconds" is overridden only in plain-tea')
    await choose({})
    expect((await open()).profile.pacing).toEqual(PROFILE.pacing)
  })

  test.each([
    [{ path: 'pacing.tailSecond' }, 'nothing is called "tailSecond" there'],
    [{ path: 'pacing.tailSeconds.more' }, 'nothing is called "more" there'],
    [{ path: 'pacing.constructor' }, 'nothing is called "constructor" there'],
    [{ value: 'long' }, 'the overrides of plain-tea make it wrong'],
    [{ path: 'status', value: 'approved' }, 'only the profile itself may say that'],
    [{ why: 'because' }, 'say why'],
  ])('is refused when it cannot be right: %j', async (change, complaint) => {
    await choose({ overrides: [{ ...slower, ...change }] })
    await expect(open()).rejects.toThrow(complaint)
  })
})

describe('what a film adds for itself', () => {
  const adds = { verbs: { stir: './code/stir.ts' }, curves: { swirl: './code/swirl.ts' } }

  test('goes by its own name, and nobody else sees it', async () => {
    await choose({ adds })
    await write('projects/black-tea/code/swirl.ts', 'export default (share: number) => share')
    const { library } = await open()
    expect(library.names).toContain('black-tea/stir')
    expect((await library.curve('black-tea/swirl'))?.(0.5)).toBe(0.5)
  })

  test('players are those for the compositor that the film chose, and each is there', async () => {
    const players = { smoke: { cup: './cup-for-smoke.tsx' }, steam: { cup: './cup.tsx' } }
    await write('extensions/pack-cups/package.json', JSON.stringify({ wonderframe: { ...verbs, players } }))
    await expect(open()).rejects.toThrow('the player "cups/cup" should be ./cup.tsx, and is not there')
    await write('extensions/pack-cups/cup.tsx', LOUD)
    expect((await open()).players).toEqual({ 'cups/cup': join(root, 'extensions/pack-cups/cup.tsx') })
  })

  test.each(['./../green-tea/code/stir.ts', './code/../../green-tea/stir.ts', '/elsewhere/stir.ts'])(
    'is its own, and not %s',
    async (file) => {
      await choose({ adds: { verbs: { stir: file } } })
      await expect(open()).rejects.toThrow('use a file of your own')
    },
  )

  test('is loaded anew for whoever must not share what it remembers', async () => {
    await choose({ adds })
    await write('projects/black-tea/code/swirl.ts', 'let asked = 0\nexport default () => (asked += 1)')
    const { library } = await open()
    const asked = async (from = library) => (await from.curve('black-tea/swirl'))?.(0)
    expect([await asked(), await asked(), await asked(library.afresh())]).toEqual([1, 2, 1])
  })

  test('must be what it says it is', async () => {
    await choose({ adds })
    await write('projects/black-tea/code/stir.ts', 'export default { play() {} }')
    await write('projects/black-tea/code/swirl.ts', 'export default 3')
    const { library } = await open()
    await expect(library.verb('black-tea/stir')).rejects.toThrow('is not a verb')
    await expect(library.curve('black-tea/swirl')).rejects.toThrow('is not a curve')
  })

  test('two owners may not share a name, nor a verb and a phrase', async () => {
    await write('extensions/pack-black-tea/package.json', '{}')
    await choose({ packs: ['black-tea'] })
    await expect(open()).rejects.toThrow('two owners are called "black-tea"')
    await choose({})
    await write('extensions/pack-cups/phrases.json', JSON.stringify({ pour: SIP }))
    await expect(open()).rejects.toThrow('"cups/pour" is both a verb and a phrase')
  })
})
