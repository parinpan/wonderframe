import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CreativeLibrary } from '../src/creative-library'

const film = join(import.meta.dirname, '..')

async function library(): Promise<CreativeLibrary> {
  return CreativeLibrary.parse(JSON.parse(await readFile(join(film, 'library.json'), 'utf8')))
}

describe('creative library', () => {
  it('lists exactly what the Blender sources declare, at the same versions', async () => {
    const root = join(film, 'blender')
    const sources = (await readdir(root, { recursive: true })).filter((name) => name.endsWith('.py'))
    const declared: string[] = []
    for (const name of sources) {
      const code = await readFile(join(root, name), 'utf8')
      for (const [, id, , version] of code.matchAll(/^@resource\("([^"]+)", "([^"]+)", "([^"]+)"/gm)) {
        declared.push(`${id}@${version}`)
      }
    }
    const catalogued = (await library()).resources.map(({ id, version }) => `${id}@${version}`)
    // A failure here means: run `npm run wf library -- --refresh`.
    expect(catalogued.sort()).toEqual(declared.sort())
  })

  it.each([
    [['tidal-locking'], 'instrument.orrery'],
    [['moon', 'measured'], 'body.moon'],
    [['lighting', 'exterior'], 'lighting.moon-and-lamp'],
  ])('finds %j', async (terms, expected) => {
    expect((await library()).search(terms)[0]?.id).toBe(expected)
  })
})
