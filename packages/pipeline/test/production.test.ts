import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Cut, CutShot } from '@wonderframe/core/production'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { Benchmark, type Measurement } from '../src/production/benchmark'
import { concurrently } from '../src/production/concurrently'
import { LibraryCatalogue } from '../src/production/library-catalogue'
import { ProductionFolder } from '../src/production/production-folder'
import { workspace } from '../src/workspace'

let scratch = ''
beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'wonderframe-test-'))
})
afterEach(() => rm(scratch, { recursive: true }))

describe('the library catalogue', () => {
  test('describes the library as it is now', async () => {
    await expect(new LibraryCatalogue(workspace.library).read()).resolves.toBeDefined()
  })

  test('refuses to be read once the Python has changed', async () => {
    await cp(workspace.library, scratch, { recursive: true, filter: (path) => !path.includes('node_modules') })
    const padlock = join(scratch, 'blender/library/instrument/padlock.py')
    await writeFile(padlock, `${await readFile(padlock, 'utf8')}\n# touched\n`)
    await expect(new LibraryCatalogue(scratch).read()).rejects.toThrow(/resources -- --refresh/)
  })
})

describe('a recorded voice', () => {
  const take = (text: string) => ({
    text,
    requestHash: 'x',
    audioFile: 'narration/one.mp3',
    durationSeconds: 1,
    characterStartSeconds: Array.from(text, () => 0),
    characterEndSeconds: Array.from(text, () => 1),
  })
  const shot = (id: string, audioFile: string | null) => ({ scene: { id }, speech: { audioFile } }) as CutShot
  const cut = { shots: [shot('one', 'narration/one.mp3'), shot('two', null)] } as unknown as Cut

  test('may not go missing from a shot', async () => {
    const folder = new ProductionFolder('film', { root: scratch })
    expect(await folder.unvoicedShots(cut)).toEqual([])
    await mkdir(folder.path)
    const track = { provider: 'elevenlabs', scenes: { one: take('Hello.') } }
    await writeFile(join(folder.path, 'narration.json'), JSON.stringify(track))
    expect(await folder.unvoicedShots(cut)).toEqual([expect.stringMatching(/^two: its words/)])
  })
})

test('work is shared out a few at a time, and answers keep their order', async () => {
  let running = 0
  let most = 0
  const doubled = await concurrently([5, 1, 4, 2, 3], 2, async (item) => {
    running += 1
    most = Math.max(most, running)
    await new Promise((resolve) => setTimeout(resolve, item))
    running -= 1
    return item * 2
  })
  expect(doubled).toEqual([10, 2, 8, 4, 6])
  expect(most).toBe(2)
})

describe('a benchmark', () => {
  const measured = (frame: number): Measurement[] => [
    {
      shot: 'one',
      quality: 'final',
      build: 1,
      warmUp: 1,
      frame,
      trace: 1,
      denoise: 1,
      syncAndSave: 1,
      peakMemoryGb: 2,
    },
  ]

  test('objects only when a frame takes clearly longer', async () => {
    const benchmark = new Benchmark(scratch)
    expect(await benchmark.compare('film', measured(6))).toEqual(['film/one/final has no baseline yet'])
    await benchmark.accept('film', measured(6), 'the first one')
    expect(await benchmark.compare('film', measured(6.5))).toEqual([])
    expect(await benchmark.compare('film', measured(8))).toEqual([expect.stringContaining('8 s a frame, was 6 s')])
  })
})
