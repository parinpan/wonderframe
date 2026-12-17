import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { runCommand } from './commands'
import { workspace } from './workspace'

/** Keys live in the environment. The file is optional, and an extension that needs a key says so itself. */
function loadKeys(): void {
  try {
    process.loadEnvFile(join(workspace.root, '.env'))
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      profile: { type: 'string' },
      frames: { type: 'string' },
      accept: { type: 'string' },
      long: { type: 'string' },
      jobs: { type: 'boolean', default: false },
      calibrate: { type: 'boolean', default: false },
      refresh: { type: 'boolean', default: false },
      record: { type: 'boolean', default: false },
    },
  })
  loadKeys()
  await runCommand(positionals, values)
}

function explain(error: unknown): unknown {
  if (error instanceof z.ZodError) return z.prettifyError(error)
  return error instanceof Error ? error.message : error
}

main().catch((error: unknown) => {
  console.error(explain(error))
  process.exitCode = 1
})
