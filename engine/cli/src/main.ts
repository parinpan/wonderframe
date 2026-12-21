import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { ProviderModule } from './context'
import { run } from './dispatch'

const root = resolve(fileURLToPath(import.meta.url), '../../../..')

/** The provider is a folder named in the root `package.json`, so the engine never imports it by name. */
async function provider(): Promise<ProviderModule> {
  const { wonderframe } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  return import(pathToFileURL(join(root, wonderframe.provider, 'index.ts')).href)
}

process.exitCode = await run(process.argv.slice(2), {
  root,
  env: process.env,
  now: () => new Date(),
  provider,
  io: {
    isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    out: (line) => console.log(line),
    async ask(question) {
      const reader = createInterface({ input: process.stdin, output: process.stdout })
      try {
        return await reader.question(question)
      } finally {
        reader.close()
      }
    },
  },
})
