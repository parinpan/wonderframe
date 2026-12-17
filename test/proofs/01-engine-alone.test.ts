import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { packages } from '../repository'
import { IsolatedCopy } from './support/isolated-copy'

/* Proof 1: the engine needs no extension, profile, project or finished film. Its tests make a film from invented parts. */

const TIMEOUT_MS = 60_000

const all = await packages()
const engine = all.filter(({ layer }) => layer === 'engine').map(({ folder }) => `engine/${folder}`)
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
  'and an engine that reaches for a look that exists is caught',
  async () => {
    const look = all.find(({ layer }) => layer === 'profiles')?.name
    const guilty = `import look from '${look}'\nexport const id: string = look.id\n`
    copy = await IsolatedCopy.of(engine)
    expect(look).toBeDefined()
    await writeFile(join(copy.path, 'engine/core/src/guilty.ts'), guilty)
    expect(await copy.typeCheck()).toContain(`Cannot find module '${look}'`)
  },
  TIMEOUT_MS,
)
