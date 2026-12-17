import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { packages } from '../repository'
import { IsolatedCopy } from './support/isolated-copy'

/* Proof 1: the engine needs no extension, profile, project or finished film. Its tests make a film from invented parts. */

const TIMEOUT_MS = 60_000

const engine = (await packages()).filter(({ layer }) => layer === 'engine').map(({ folder }) => `engine/${folder}`)
let copy: IsolatedCopy
afterEach(() => copy.remove())

test(
  'the engine type-checks and passes its tests with nothing else there',
  async () => {
    copy = await IsolatedCopy.of(engine)
    expect(await copy.check()).toBe('')
  },
  TIMEOUT_MS,
)

test(
  'and an engine that reaches for a look is caught',
  async () => {
    copy = await IsolatedCopy.of(engine)
    const guilty = "import look from '@wonderframe/profile-plain'\nexport const id: string = look.id\n"
    await writeFile(join(copy.path, 'engine/core/src/guilty.ts'), guilty)
    expect(await copy.check()).toContain("Cannot find module '@wonderframe/profile-plain'")
  },
  TIMEOUT_MS,
)
