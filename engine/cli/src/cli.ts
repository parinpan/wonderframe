import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { runCommand } from './commands'
import { workspace } from './workspace'

/** A shell reports 128 plus the signal's number. */
const STOP_SIGNALS = { SIGINT: 2, SIGTERM: 15 }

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

/** Leaving through the usual door, so that work folders are removed. */
for (const [signal, number] of Object.entries(STOP_SIGNALS)) process.once(signal, () => process.exit(128 + number))

main().catch((error: unknown) => {
  console.error(explain(error))
  process.exitCode = 1
})
