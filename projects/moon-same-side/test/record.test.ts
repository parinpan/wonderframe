import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { episode } from '../episode'
import { proof } from '../proof'

const record = join(import.meta.dirname, '..', 'record')
const read = async (name: string) => JSON.parse(await readFile(join(record, `${name}.json`), 'utf8'))

// The record keeps how each film was declared after the engine that read it is gone. Until then, it must say exactly
// what the old files say, and nothing has been retyped.
it('records how both films were declared, exactly as the old files export it', async () => {
  expect(await read('episode')).toStrictEqual(JSON.parse(JSON.stringify(episode)))
  expect(await read('proof')).toStrictEqual(JSON.parse(JSON.stringify(proof)))
  // Nothing was lost on the way: JSON keeps every value these files hold.
  expect(JSON.parse(JSON.stringify(episode))).toStrictEqual(episode)
  expect(JSON.parse(JSON.stringify(proof))).toStrictEqual(proof)
})
