import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { CommittedWorld, FILM, WORLD } from './support/committed-world'
import { likeness, readPicture } from './support/picture'
import { BETTER_CHEST } from './support/shared-world'

/*
 * Proof 16: a final is made of exactly what was locked and committed, and whoever has that commit can make it again.
 * Everything here runs as `wf` would, from an engine of its own that can be edited.
 */

const FRAMES = [3, 20, 50]
const FINAL = ['final', FILM, `--frames=${FRAMES.join(',')}`]
const FILES = FRAMES.map((frame) => `final-${String(frame).padStart(4, '0')}.png`)
const LOCK = `projects/${FILM}/production.lock.json`
const SAME_DB = 60

const opened: CommittedWorld[] = []
let world: CommittedWorld
beforeEach(async () => {
  world = await CommittedWorld.open()
  opened.push(world)
  await succeeds(world, ['lock', FILM])
  await world.commit()
})
afterEach(() => Promise.all(opened.splice(0).map((each) => each.remove())))

/** With what it said, where it does not. */
async function succeeds(where: CommittedWorld, args: readonly string[]): Promise<string> {
  const { code, text } = await where.wf(args)
  expect(code, text).toBe(0)
  return text
}

const delivered = async () => (await readdir(join(world.root, 'out', FILM))).filter((name) => !name.startsWith('.'))

test('whoever has the commit on a receipt gets the same lock and the same pictures', async () => {
  await succeeds(world, FINAL)
  expect(await delivered()).toEqual(FILES.flatMap((name) => [name, `${name}.receipt.json`]))
  const { commit } = JSON.parse((await world.read(`out/${FILM}/${FILES[0]}.receipt.json`)).toString())

  // Work goes on, so that only the receipt leads back.
  await world.edit('engine/core/src/shot-compiler.ts', 'this.clock.at(style.pacing.leadSeconds)', 'this.clock.at(1)')
  await world.commit()
  const clone = await world.cloneAt(commit)
  opened.push(clone)
  expect(await succeeds(clone, ['lock', FILM])).toContain('nothing changed')
  expect((await clone.read(LOCK)).equals(await world.read(LOCK))).toBe(true)
  await succeeds(clone, FINAL)
  for (const name of FILES) {
    const [one, other] = [world, clone].map(({ root }) => join(root, 'out', FILM, name))
    expect(likeness(await readPicture(one ?? ''), await readPicture(other ?? ''))).toBeGreaterThanOrEqual(SAME_DB)
  }
})

describe('an edit to the engine', () => {
  const changes: Record<string, [file: string, from: string, to: string, why: string]> = {
    'that moves the words': [
      'shot-compiler.ts',
      'this.clock.at(style.pacing.leadSeconds)',
      'this.clock.at(style.pacing.leadSeconds + 0.2)',
      'treasure: its words, voice, timing or arrangement changed',
    ],
    'that wraps a label elsewhere': [
      'labels.ts',
      'Math.floor(widthPx / (px * letterWidth))',
      'Math.floor(widthPx / (px * letterWidth) / 3)',
      'treasure: its words, voice, timing or arrangement changed',
    ],
    'that splits captions elsewhere': [
      'captions.ts',
      'longestPhrase: longest,',
      'longestPhrase: _, longest = 12,',
      'treasure: its words, voice, timing or arrangement changed',
    ],
  }
  test.each(Object.entries(changes))('%s is refused', async (_, [file, from, to, why]) => {
    await world.edit(`engine/core/src/${file}`, from, to)
    await world.commit()
    const { code, text } = await world.wf(FINAL)
    expect(code).toBe(1)
    expect(text).toContain(`not as it was locked: ${why}`)
  })

  test('that changes nothing in the film does not matter', async () => {
    await world.edit('engine/core/src/labels.ts', 'function wrapLabel(', '/** Said better. */\nfunction wrapLabel(')
    await world.commit()
    await succeeds(world, FINAL)
  })
})

test('an edit to whatever draws is refused, even a comment', async () => {
  for (const path of ['extensions/renderer-flat/picture.ts', `${WORLD}/skin.tsx`]) {
    const text = await world.read(path)
    await world.write(path, `// Said better.\n${text}`)
    await world.commit()
    const said = await world.wf(FINAL)
    expect(said.code).toBe(1)
    expect(said.text).toContain(`${path} was edited`)
    await world.write(path, text)
    await world.commit()
  }
})

test('another look is refused, whatever is locked', async () => {
  const { code, text } = await world.wf([...FINAL, '--profile=plain'])
  expect(code).toBe(1)
  expect(text).toContain('--profile is for looking')
})

test('nothing is published if something changed while it was drawn', async () => {
  const chest = `${WORLD}/resources/chest/chest.glb`
  const drawn = join(world.root, '.wonderframe', FILM, 'flat')
  const whenDrawn = async () => {
    while ((await readdir(drawn).catch(() => [])).length === 0) await new Promise((done) => setTimeout(done, 20))
    await world.write(chest, BETTER_CHEST)
  }
  const { code, text } = await world.wf(FINAL, whenDrawn)
  expect(code).toBe(1)
  expect(text).toContain('changed while it was drawn, so it was not published')
  expect(text).toContain(`${chest} was edited (treasure/stage)`)
  expect(await delivered().catch(() => [])).toEqual([])
})
