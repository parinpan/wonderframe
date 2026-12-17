import { mkdir, mkdtemp, open as openFile, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FilmInProgress } from '@wonderframe/core'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { RemotionSession } from '../src/compositor'
import type { LiveFilmProps } from '../src/latest'
import { LiveWindow } from '../src/live-window'
import { LIVE_FILM, sourceFile } from '../src/served'

// Nothing is opened here. What the page does with these files is tested in `live-film.test.tsx`.
vi.mock('../src/run', () => ({ remotion: async () => undefined }))

let folder = ''
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'wonderframe-window-'))
  await mkdir(join(folder, 'public'))
  await mkdir(join(folder, 'narration'))
  await writeFile(join(folder, 'card.svg'), 'the first card')
  await writeFile(join(folder, 'narration/one.mp3'), 'the first take')
})
afterEach(() => rm(folder, { recursive: true }))

function film(problems: readonly string[] = []): FilmInProgress {
  const source = { player: 'still', files: { 'card.svg': join(folder, 'card.svg') }, isKept: false, data: null }
  const speech = { text: 'One.', audioFile: 'narration/one.mp3', startFrame: 0 }
  const shots = [{ id: 'one', layers: [{ name: 'card', mask: null, source }], speech }]
  return { shots, projectPath: folder, problems, durationInFrames: 3, style: {} } as unknown as FilmInProgress
}
const open = () =>
  LiveWindow.open(film(), { entry: '', propsFile: join(folder, 'props.json'), served: join(folder, 'public') })
const served = async (file: string) => readFile(join(folder, 'public', file), 'utf8')
const live = async (): Promise<LiveFilmProps> => JSON.parse(await served(LIVE_FILM))

async function playedIn({ shots: [shot] }: LiveFilmProps) {
  const [layer] = shot?.layers ?? []
  if (!layer || !shot?.speech?.audioFile) throw new Error('nothing is played')
  return [await served(sourceFile(layer, 'card.svg')), await served(shot.speech.audioFile)]
}

test('only what is said changes when a film cannot be shown, even if its files are gone or spoilt', async () => {
  const window = await open()
  await rm(join(folder, 'card.svg'))
  await writeFile(join(folder, 'narration/one.mp3'), 'noise')
  await expect(window.show(film())).rejects.toThrow()
  await window.tell(['the card is gone'])
  const told = await live()
  expect(told.problems).toEqual(['the card is gone'])
  expect(told.durationInFrames).toBe(3)
  expect(await playedIn(told)).toEqual(['the first card', 'the first take'])
})

test('a drawing or a voice that changed has another name, so no browser plays the one it remembers', async () => {
  const window = await open()
  await window.show(film())
  const before = await live()
  await window.show(film())
  expect(await live()).toEqual(before)
  await writeFile(join(folder, 'card.svg'), 'the second card')
  await writeFile(join(folder, 'narration/one.mp3'), 'the second take')
  await window.show(film(['one thing']))
  const after = await live()
  expect(await playedIn(after)).toEqual(['the second card', 'the second take'])
  expect(await playedIn(before)).toEqual(['the first card', 'the first take'])
  expect(after.problems).toEqual(['one thing'])
})

test('whoever is reading the film while it changes reads a whole one', async () => {
  const window = await open()
  await window.tell(['the first'])
  const reading = await openFile(join(folder, 'public', LIVE_FILM))
  await window.tell(['the second'])
  expect(JSON.parse(await reading.readFile('utf8')).problems).toEqual(['the first'])
  await reading.close()
  expect((await live()).problems).toEqual(['the second'])
})

test('a preview knows every player there is, since the next edit may need another', async () => {
  const players = { 'yard/globe': '/yard/globe.tsx', 'yard/hedge': '/yard/hedge.tsx' }
  await new RemotionSession(join(folder, 'stages'), 'a-skin', folder).preview({ ...film(), name: 'film', players })
  const entry = (await readdir(folder)).find((name) => name.startsWith('entry-')) ?? ''
  const text = await readFile(join(folder, entry), 'utf8')
  expect(text).toContain('/yard/hedge.tsx')
  expect(text).toContain('import { liveFilmRoot }')
})
