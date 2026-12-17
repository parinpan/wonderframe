import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Catalogue, CatalogueSchema, ProductionSchema } from '@wonderframe/core/production'
import { describe, expect, test } from 'vitest'

const root = resolve(import.meta.dirname, '../../..')

async function sources(folder: string, ending: RegExp): Promise<[name: string, text: string][]> {
  const names = (await readdir(join(root, folder), { recursive: true })).filter(
    (name) => ending.test(name) && !name.includes('node_modules'),
  )
  return Promise.all(
    names.map(
      async (name): Promise<[string, string]> => [
        `${folder}/${name}`,
        await readFile(join(root, folder, name), 'utf8'),
      ],
    ),
  )
}

describe('the engine, the library, the looks and the films stay apart', () => {
  test('neither engine nor library knows any profile', async () => {
    const neutral = [
      ...(await sources('packages/core/src/production', /\.ts$/)),
      ...(await sources('packages/renderer-blender/src', /\.ts$/)),
      ...(await sources('packages/compositor/src', /\.tsx?$/)),
      ...(await sources('packages/renderer-blender/blender', /\.py$/)),
      ...(await sources('packages/library/blender', /\.py$/)),
    ]
    expect(neutral.length).toBeGreaterThan(15)
    expect(neutral.filter(([, text]) => /night.?workshop|profile-/i.test(text)).map(([name]) => name)).toEqual([])
  })

  test('library assets never choose a colour', async () => {
    const coloured = (await sources('packages/library/blender', /\.py$/)).filter(([, text]) =>
      /srgb|#[0-9a-fA-F]{6}|palette|ShaderNode/.test(text),
    )
    expect(coloured.map(([name]) => name)).toEqual([])
  })

  test('only one module writes results, and it never leaves half a file', async () => {
    const writers = (await sources('packages/renderer-blender/blender', /\.py$/)).filter(([, text]) =>
      /write_text|write_bytes|json\.dump\(|open\([^)]*['"][wa]/.test(text),
    )
    expect(writers.map(([name]) => name)).toEqual(['packages/renderer-blender/blender/engine/files.py'])
  })

  test('productions are only declarations', async () => {
    for (const [name, text] of await sources('productions', /production\.ts$/)) {
      expect(
        [...text.matchAll(/from '([^']+)'/g)].map(([, from]) => from),
        name,
      ).toEqual(['@wonderframe/library'])
      expect(text, name).not.toMatch(/=>|function|\bif\b|\bfor\b|\blet\b|Math\./)
      const { default: film } = (await import(join(root, name))) as { default: unknown }
      const parsed = ProductionSchema.parse(film)
      expect(JSON.parse(JSON.stringify(parsed))).toEqual(parsed)
    }
  })
})

test('the generated names match the catalogue', async () => {
  const catalogue = new Catalogue(
    CatalogueSchema.parse(JSON.parse(await readFile(join(root, 'packages/library/catalogue.json'), 'utf8'))),
  )
  expect(await readFile(join(root, 'packages/library/src/names.generated.ts'), 'utf8')).toBe(catalogue.toTypeScript())
})

test('every workspace package is type-checked', async () => {
  const { include } = JSON.parse(await readFile(join(root, 'tsconfig.json'), 'utf8')) as { include: string[] }
  const { workspaces } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { workspaces: string[] }
  for (const workspace of workspaces)
    expect(
      include.some((pattern) => pattern.startsWith(workspace)),
      workspace,
    ).toBe(true)
})
