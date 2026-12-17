import { cp, rename, writeFile } from 'node:fs/promises'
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
