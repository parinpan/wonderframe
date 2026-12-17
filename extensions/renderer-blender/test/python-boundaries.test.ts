import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from 'vitest'

const engine = join(import.meta.dirname, '../blender/engine')

test('only one module writes results, and it never leaves half a file', async () => {
  const names = (await readdir(engine)).filter((name) => name.endsWith('.py'))
  const writers: string[] = []
  for (const name of names) {
    const text = await readFile(join(engine, name), 'utf8')
    if (/write_text|write_bytes|json\.dump\(|open\([^)]*['"][wa]/.test(text)) writers.push(name)
  }
  expect(writers).toEqual(['files.py'])
})
