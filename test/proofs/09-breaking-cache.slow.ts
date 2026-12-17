import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { exists } from '../repository'
import { BLENDER, FurryStudio, SAME_DB, worst } from './support/furry-shot'

/*
 * Proof 9, with the real renderer: whatever goes wrong, the next command ends with the right picture.
 * `engine/cache/test` does the same to the cache alone, many more times and much faster.
 */

if (!(await exists(BLENDER))) throw new Error(`there is no Blender at ${BLENDER}; set BLENDER_PATH`)

const FRAMES = [0, 4, 9, 12]
const LOOK = 'parts/profiles/daylight/blender/look/surfaces/matt.py'
const PALE = 'Base_Color=(tone, tone, tone)'
const DARK = 'Base_Color=(tone / 12, tone / 12, tone / 12)'
/** From before Blender starts until it is drawing. */
const EDIT_AFTER_MS = [0, 100, 400, 900, 1500, 2500, 4000]

let studio: FurryStudio
beforeEach(async () => {
  studio = await FurryStudio.open()
})
afterEach(() => studio.close())

/** What each version of the look should give, drawn with nobody interfering. */
async function references() {
  const pale = await studio.draw('reference', FRAMES)
  await studio.sabotage(LOOK, PALE, DARK)
  const dark = await studio.draw('reference', FRAMES)
  await studio.sabotage(LOOK, DARK, PALE)
  expect(worst(pale, dark)).toBeLessThan(SAME_DB / 2)
  return { pale, dark }
}

function drawElsewhere(cache: string, frames: readonly number[] = FRAMES) {
  const script = join(import.meta.dirname, 'support/draw-furry.ts')
  const args = ['--import', 'tsx', script, studio.folder, cache, frames.join(',')]
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  const said: string[] = []
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (text: Buffer) => said.push(text.toString()))
  return { child, closed: once(child, 'close'), said }
}

test('an edit at any stage of a render, followed by a kill or not, never mixes two versions', async () => {
  const { pale, dark } = await references()
  for (const [index, delay] of EDIT_AFTER_MS.entries()) {
    const { child, closed } = drawElsewhere('edited')
    await pause(delay)
    await studio.sabotage(LOOK, PALE, DARK)
    if (index % 2 === 0) {
      await pause(300)
      child.kill('SIGKILL')
    }
    await closed
    expect(worst(dark, await studio.draw('edited', FRAMES)), `dark, edited after ${delay} ms`).toBeGreaterThan(SAME_DB)
    await studio.sabotage(LOOK, DARK, PALE)
    expect(worst(pale, await studio.draw('edited', FRAMES)), `pale, edited after ${delay} ms`).toBeGreaterThan(SAME_DB)
    await rm(join(studio.folder, 'caches/edited'), { recursive: true })
  }
})

test('two commands at once start one Blender between them', async () => {
  const both = [drawElsewhere('shared'), drawElsewhere('shared')]
  const codes = await Promise.all(both.map(({ closed }) => closed))
  expect(codes.map(([code]) => code)).toEqual([0, 0])
  const said = both.flatMap((one) => one.said).join('')
  expect(said.match(/hop built/g)?.length).toBe(1)
  expect(said).toContain('waiting: another command is making hop-final')
})

test.runIf(process.platform === 'darwin')('a full disk is an error, and what was finished is right', async () => {
  const image = join(studio.folder, 'small.dmg')
  const disk = join(studio.folder, 'disk')
  await mkdir(disk)
  execFileSync('hdiutil', ['create', '-size', '4m', '-fs', 'HFS+', '-volname', 'small', image], { stdio: 'ignore' })
  execFileSync('hdiutil', ['attach', image, '-mountpoint', disk, '-nobrowse'], { stdio: 'ignore' })
  const somethingElse = join(disk, 'something-else')
  await writeFile(somethingElse, Buffer.alloc(1_000_000, 1))
  try {
    const cache = join(disk, 'cache')
    const many = Array.from({ length: 24 }, (_, frame) => frame)
    const { closed, said } = drawElsewhere(cache, many)
    expect((await closed)[0]).toBe(1)
    expect(said.join('')).toMatch(/No space left|disk full/i)
    const [entry = ''] = await readdir(join(cache, 'entries'))
    const finished = (await readdir(join(cache, 'entries', entry))).map((name) => Number(name.slice(0, 4)))
    expect(finished.length).toBeGreaterThan(0)
    expect(await readdir(join(cache, 'work'))).toEqual([])
    // What anyone would do next: make room.
    await rm(somethingElse)
    const reference = await studio.draw('reference', finished)
    const log = vi.spyOn(console, 'log')
    expect(worst(reference, await studio.draw(cache, finished))).toBeGreaterThan(SAME_DB)
    expect(log.mock.calls.flat().join()).not.toMatch(/built|damaged/)
  } finally {
    execFileSync('hdiutil', ['detach', disk, '-force'], { stdio: 'ignore' })
  }
})

const BEGINNING = 'from engine.look import Piece'
const TEXT = JSON.stringify(import.meta.filename)
test.each([
  ['opens', `open(${TEXT}).close()`, 'files used but not declared'],
  ['has Blender load', `import bpy\nbpy.data.texts.load(${TEXT})`, 'files used but not declared'],
  ['imports', `import bpy\ndef bring_in():\n    bpy.ops.wm.obj_import(filepath=${TEXT})`, 'cannot be watched'],
])('a part that %s a file it did not declare is refused', async (_, reading, message) => {
  await studio.sabotage(LOOK, BEGINNING, `${BEGINNING}\n\n${reading}`)
  await expect(studio.draw('reading', [0])).rejects.toThrow(message)
})
