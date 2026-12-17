import { chmod, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Catalogue } from '@wonderframe/core'
import { STAGE } from '@wonderframe/standard'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { BlenderLook, BlenderLookSchema, BlenderRenderer } from '../src'
import { BlenderProcess } from '../src/blender-process'

let folder = ''
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wonderframe-stop-'))
})
afterEach(() => rm(folder, { recursive: true }))

const PID = 'blender.pid'
async function standIn(script: string): Promise<string> {
  const file = join(folder, 'blender')
  await writeFile(file, `#!/bin/sh\n${script}\n`)
  await chmod(file, 0o755)
  return file
}
/** Answers at once when it is asked for its version, and otherwise never ends. */
const endless = () =>
  standIn(`[ "$1" = --version ] && echo "Blender 1.2.3" && exit\necho $$ > "${join(folder, PID)}"\nexec sleep 60`)

const started = () =>
  vi.waitFor(async () => Number((await readFile(join(folder, PID), 'utf8')).trim() || Number.NaN), { timeout: 5000 })
const isAlive = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

const LOOK = {
  recipes: './look',
  palette: {},
  grade: { viewTransform: 'AgX', contrast: 'None', shutter: 0, bloomStrength: 0, bloomSize: 0, bloomThreshold: 1 },
  apertureBlades: 0,
  surfaces: {},
  lights: {},
  guides: {},
  lamps: null,
}
const EMPTY = { version: '1.0.0', module: 'engine.geometry', options: {}, surfaces: [] }
const plan = { id: 'one', name: 'stage', set: { id: 'set.room', ...EMPTY }, cast: {}, light: null, guide: null }

test.each(['draw', 'survey', 'places'] as const)('told to stop, %s ends Blender and is not finished', async (work) => {
  await cp(join(import.meta.dirname, '../blender'), join(folder, 'renderer'), { recursive: true })
  const renderer = new BlenderRenderer({
    blenderPath: await endless(),
    root: folder,
    enginePath: join(folder, 'renderer'),
    assets: [],
    look: new BlenderLook('bare', BlenderLookSchema.parse(LOOK), folder),
    cacheFolder: join(folder, 'cache'),
  })
  const drawing = { kind: STAGE, plan }
  const none = new Catalogue([])
  const { signal, abort } = stopper()
  const working = {
    draw: () => renderer.draw(drawing, none, 'draft', [0], signal),
    survey: () => renderer.survey(drawing, none, { isCalibrated: false, stop: signal }),
    places: () => renderer.places(drawing, none, ['ball.whole'], signal),
  }[work]()
  const ended = expect(working).rejects.toThrow(/abort/i)
  const pid = await started()
  expect(isAlive(pid)).toBe(true)
  abort()
  await ended
  await vi.waitFor(() => expect(isAlive(pid)).toBe(false))
})

test('a failure begins with what Python said last, and keeps the rest for whoever wants it', async () => {
  const blender = await standIn(
    'echo "Traceback (most recent call last):"\necho "ValueError: no such button"\necho "Error: script failed"\nexit 1',
  )
  const failing = new BlenderProcess(blender, 'run.py').run('plates', {})
  const message = await failing.catch(({ message }: Error) => message)
  expect(String(message).split('\n')[0]).toBe('Blender stopped with code 1: ValueError: no such button')
  expect(message).toContain('Traceback')
})

function stopper() {
  const controller = new AbortController()
  return { signal: controller.signal, abort: () => controller.abort() }
}
