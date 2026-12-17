import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, test, vi } from 'vitest'
import { BlenderProcess } from '../src/blender-process'

afterEach(() => vi.unstubAllEnvs())

test('nothing about this computer that could change a picture reaches Blender', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-env-'))
  try {
    const standIn = join(folder, 'blender')
    await writeFile(standIn, '#!/bin/sh\necho "Blender 1.2.3"\necho "build hash: abc"\nenv\n')
    await chmod(standIn, 0o755)
    vi.stubEnv('OCIO', '/another/colour/config')
    vi.stubEnv('PYTHONPATH', '/another/python')
    const said = await new BlenderProcess(standIn, 'run.py').version()
    expect(said).toContain('build hash: abc')
    expect(said).not.toMatch(/OCIO|PYTHONPATH/)
    expect(said).toContain('BLENDER_USER_RESOURCES=')
  } finally {
    await rm(folder, { recursive: true })
  }
})
