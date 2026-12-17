import { EventEmitter } from 'node:events'
import { beforeEach, expect, test, vi } from 'vitest'
import { remotion } from '../src/run'

/* What Remotion is told, and what its end means. Nothing is started. `run.test.ts` starts something. */

const spawn = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ spawn }))

const FILES = { entry: 'entry.ts', propsFile: 'props.json', served: 'public' }

function ending(code: number | null, signal: NodeJS.Signals | null = null) {
  spawn.mockImplementation(() => {
    const child = new EventEmitter()
    setImmediate(() => child.emit('exit', code, signal))
    return child
  })
}
beforeEach(() => spawn.mockReset())

test('a preview gets a studio of its own, whatever else is open', async () => {
  ending(0)
  await remotion('studio', FILES, [])
  await remotion('render', FILES, ['film', 'film.mp4'])
  const [studio, render] = spawn.mock.calls.map(([, args]) => args as string[])
  expect(studio).toContain('--force-new')
  expect(render).not.toContain('--force-new')
})

test('a person may stop a studio, but a render that was stopped is no film', async () => {
  ending(null, 'SIGINT')
  await remotion('studio', FILES, [])
  await expect(remotion('render', FILES, [])).rejects.toThrow('remotion render ended with SIGINT')
  ending(1)
  await expect(remotion('studio', FILES, [])).rejects.toThrow('remotion studio ended with code 1')
})
