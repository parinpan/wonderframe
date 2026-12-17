import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'

const RUN = join(import.meta.dirname, '../src/run.ts')

/** A program that says which one it is, and then never ends. */
const ENDLESS = 'console.log(process.pid); setInterval(() => {}, 1000)'
const OURS = `
  import { run } from ${JSON.stringify(RUN)}
  process.once('SIGTERM', () => process.exit(143))
  void run(process.execPath, ['-e', ${JSON.stringify(ENDLESS)}])
`

const isAlive = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

test('what we start never outlives us, even when only we are told to stop', async () => {
  const args = ['--import', 'tsx', '--input-type=module', '-e', OURS]
  const us = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] })
  const [said] = await once(us.stdout, 'data')
  const started = Number(String(said))
  try {
    expect(isAlive(started)).toBe(true)
    us.kill('SIGTERM')
    await once(us, 'exit')
    await vi.waitFor(() => expect(isAlive(started)).toBe(false), { timeout: 4000 })
  } finally {
    if (isAlive(started)) process.kill(started)
  }
})
