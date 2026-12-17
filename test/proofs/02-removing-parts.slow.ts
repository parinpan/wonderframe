import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { Installed, ProjectFolder, Studio, Workspace } from '@wonderframe/cli'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { exists, livingProjects, type Package, packages, ROOT } from '../repository'
import { buildAll } from './support/building'
import { DAYLIGHT } from './support/invented-workspace'
import { IsolatedCopy } from './support/isolated-copy'

/*
 * Proof 2: any extension or profile can be removed, and only what said that it needs it notices. A package that passes
 * with nothing but what it declares cannot miss anything else, so each is tried that way. Then each is taken from a
 * workspace that has all of them, to see what every film says.
 */

const all = await packages()
const shared = all.filter(({ layer }) => layer !== 'projects')
const removable = shared.filter(({ layer }) => layer !== 'engine')
const films = await livingProjects(all)

const placeOf = ({ layer, folder }: Package) => `${layer}/${folder}`

/** What a film calls it. */
function nameIn({ layer, folder }: Package): string {
  return layer === 'extensions' ? folder.replace(/^[a-z]+-/, '') : folder
}

/** A package, and everything it depends on, however far. */
function closure(one: Package): Package[] {
  const found = new Set([one])
  for (const each of found) {
    for (const other of shared) if (each.dependencies.includes(other.name)) found.add(other)
  }
  return [...found]
}

describe('alone with what it declares', () => {
  test.each(removable.map((one) => [placeOf(one), one] as const))('%s passes', async (place, one) => {
    const needed = closure(one)
    const copy = await IsolatedCopy.of(needed.map(placeOf))
    try {
      expect(await copy.check()).toBe('')
      if (!(await exists(join(copy.path, place, 'resources')))) return
      const isPack = one.layer === 'extensions'
      if (isPack) await cp(DAYLIGHT, join(copy.path, 'profiles/daylight'), { recursive: true })
      const owner = { name: nameIn(one), folder: join(copy.path, place) }
      const packs = needed.filter((each) => each !== one && each.folder.startsWith('pack-')).map(placeOf)
      const look = join(copy.path, isPack ? 'profiles/daylight' : place)
      const { built, wrong } = await buildAll(owner, packs, { root: copy.path, look, isForgiving: isPack })
      expect(wrong).toEqual([])
      expect(built).toBeGreaterThan(0)
    } finally {
      await copy.remove()
    }
  })

  test('and one that uses something it did not declare is caught', async () => {
    const [quiet, other] = ['review', 'narrator'].map((kind) => removable.find(({ folder }) => folder.startsWith(kind)))
    if (!(quiet && other)) throw new Error('there is nothing to plant a mistake in')
    const copy = await IsolatedCopy.of(closure(quiet).map(placeOf))
    try {
      await writeFile(join(copy.path, placeOf(quiet), 'src/guilty.ts'), `export { default } from '${other.name}'\n`)
      expect(await copy.typeCheck()).toContain(`Cannot find module '${other.name}'`)
    } finally {
      await copy.remove()
    }
  })
})

const GUIDE = join(ROOT, 'docs/engine.md')
const README = join(ROOT, 'extensions/renderer-blender/README.md')
/** Two boards that go by one name and are for different things. `rope` is promised, and no crate has any. */
const CRATE = `
from engine import geometry as g

class Crate:
    def __init__(self, sides):
        self.parts = {"whole": [sides]}

def build(look, trim):
    board, again, other = look.surface("timber", "board"), look.surface("timber", "board"), look.surface("metal", "board")
    if board != again or board == other:
        raise ValueError("a surface is mistaken for another")
    if trim == "painted":
        look.surface("paint")
        look.lamp("glint", (0, 0, 0), 1, 1)
    return Crate(g.rounded_box("Sides", (-1, -1, 0), (1, 1, 1), 0.05, board))
`

describe('a resource of somebody new', () => {
  let copy: IsolatedCopy
  beforeAll(async () => {
    copy = await IsolatedCopy.of(shared.filter(({ folder }) => !folder.startsWith('pack-')).map(placeOf))
    await cp(DAYLIGHT, join(copy.path, 'profiles/daylight'), { recursive: true })
  })
  afterAll(() => copy.remove())

  /** A pack with one resource in it, which may change between builds. */
  async function packOf(name: string, code: string) {
    const folder = join(copy.path, `extensions/pack-${name}`)
    const its = join(folder, 'resources', name)
    await mkdir(its, { recursive: true })
    await writeFile(join(its, `${name}.py`), code)
    const at = { root: copy.path, look: join(copy.path, 'profiles/daylight'), isForgiving: true }
    return async (definition: string) => {
      await writeFile(join(its, 'resource.json'), definition)
      return buildAll({ name, folder }, [], at)
    }
  }

  test('may have a surface or a lamp with one option only, and one that it never has is caught', async () => {
    const build = await packOf('crate', CRATE)
    const surfaces = { timber: 'Boards', metal: 'Bands', paint: 'Only if painted' }
    const crateWith = (more: object) =>
      JSON.stringify({
        summary: 'A crate',
        licence: 'invented',
        parts: { whole: 'All of it' },
        options: { trim: { values: ['bare', 'painted'] } },
        surfaces,
        lamps: { glint: 'Only if painted' },
        ...more,
        forms: { blender: './crate.py' },
      })
    expect(await build(crateWith({}))).toEqual({ built: 2, wrong: [] })
    const never = async (more: object) => (await build(crateWith(more))).wrong
    expect(await never({ surfaces: { ...surfaces, rope: 'Nothing' } })).toEqual([
      'crate/crate never has the surfaces rope',
    ])
    expect(await never({ lamps: { glint: 'Only if painted', spark: 'Nothing' } })).toEqual([
      'crate/crate never has the lamps spark',
    ])
  })

  test('can be made just as the documents say', async () => {
    const [, code = ''] = /```python\n("""A kettle.*?)```/s.exec(await readFile(README, 'utf8')) ?? []
    const [, definition = ''] =
      /```json\n(\{\n {2}"summary": "A kettle.*?)```/s.exec(await readFile(GUIDE, 'utf8')) ?? []
    const build = await packOf('kettle', code)
    expect(await build(definition)).toEqual({ built: 2, wrong: [] })
  })
})

describe('taken from a whole workspace', () => {
  let copy: IsolatedCopy
  const before = new Map<string, string>()
  beforeAll(async () => {
    copy = await IsolatedCopy.of(shared.map(placeOf))
    for (const id of films) {
      await cp(join(ROOT, 'projects', id), join(copy.path, 'projects', id), { recursive: true })
      before.set(id, await compiled(id))
    }
  })
  afterAll(() => copy.remove())

  async function compiled(id: string): Promise<string> {
    const where = new Workspace(copy.path)
    const folder = new ProjectFolder(id, where.projects)
    const places = { root: where.root, cacheFolder: where.cacheOf(id), outputFolder: where.outputOf(id) }
    return JSON.stringify(await new Studio(folder, await new Installed(where).open(folder), places).compile())
  }

  test.each(removable.map((one) => [placeOf(one), one] as const))(
    '%s is missed by name, or not at all',
    async (place, one) => {
      const aside = join(copy.path, `without-${basename(place)}`)
      await rename(join(copy.path, place), aside)
      try {
        for (const id of films) {
          const film = all.find(({ layer, folder }) => layer === 'projects' && folder === id)
          const isNeeded = film && closure(film).includes(one)
          const said = await compiled(id).catch((error: unknown) => String(error))
          if (!isNeeded) expect(said).toBe(before.get(id))
          else expect(said).toMatch(new RegExp(`^Error: there is no .+ called "${nameIn(one)}`))
        }
      } finally {
        await rename(aside, join(copy.path, place))
      }
    },
  )
})
