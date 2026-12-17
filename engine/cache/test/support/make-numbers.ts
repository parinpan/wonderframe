import { appendFile } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { RenderCache } from '../../src'

/* A command that slowly makes numbered files, to be run in processes of its own and killed. */

const [path = '', count = '0', milliseconds = '0', log = ''] = process.argv.slice(2)
const names = Array.from({ length: Number(count) }, (_, index) => `${index}.txt`)

const cache = await RenderCache.open(path)
await cache.fill({ name: 'numbers', key: 'one' }, names, async (missing, folder) => {
  for (const name of missing) {
    await pause(Number(milliseconds))
    await cache.publish(folder, name, `this is ${name}`)
    await appendFile(log, `${name}\n`)
  }
})
