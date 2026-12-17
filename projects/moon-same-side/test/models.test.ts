import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { AssetManifestSchema } from '#episode'
import { ModelInspection } from './model-inspection'

const library = join(import.meta.dirname, '../toolkit/assets/library')

async function inspect(id: string): Promise<ModelInspection> {
  const manifest = AssetManifestSchema.parse(JSON.parse(await readFile(join(library, id, 'manifest.json'), 'utf8')))
  expect(manifest.id).toBe(id)
  return ModelInspection.open(manifest, join(library, id, `${id}.glb`))
}

describe('asset library', () => {
  let earth: ModelInspection
  let moon: ModelInspection
  beforeAll(async () => {
    ;[earth, moon] = await Promise.all([inspect('earth'), inspect('moon')])
  })

  it('matches every manifest', async () => {
    const entries = await readdir(library, { withFileTypes: true })
    const ids = entries.filter((entry) => entry.isDirectory()).map(({ name }) => name)
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect((await inspect(id)).problems()).toEqual([])
  })

  it('gives Earth its published equatorial and polar radii', () => {
    expect(earth.extentKm('Ocean', 0)).toBeCloseTo(6378.1, 0)
    expect(earth.extentKm('Ocean', 1)).toBeCloseTo(6356.8, 0)
  })

  it('keeps the Moon-to-Earth size ratio', () => {
    expect(moon.meanRadiusKm('Surface') / earth.meanRadiusKm('Ocean')).toBeCloseTo(1737.4 / 6371.0, 3)
  })

  // Seas and highlands that only line up if the map is neither mirrored, flipped nor rotated.
  it.each([
    { sea: 'Mare Humorum', at: [-24, -39], otherwise: 'mirrored east to west', bright: [-24, 39] },
    { sea: 'Mare Imbrium', at: [33, -16], otherwise: 'flipped north to south', bright: [-33, -16] },
    { sea: 'Mare Crisium', at: [17, 59], otherwise: 'turned half way round', bright: [17, -121] },
  ])('has $sea in place, not $otherwise', ({ at, bright }) => {
    const [seaLat = 0, seaLon = 0] = at
    const [otherLat = 0, otherLon = 0] = bright
    const brightHighlandCrater = moon.brightnessAt('Surface', -43.3, -11.4) // Tycho
    const sea = moon.brightnessAt('Surface', seaLat, seaLon)
    expect(sea).toBeLessThan(brightHighlandCrater - 0.2)
    expect(sea).toBeLessThan(moon.brightnessAt('Surface', otherLat, otherLon) - 0.1)
  })
})
