import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FilmIngredients } from '@wonderframe/core'
import { expect, test } from 'vitest'
import { RemotionSession } from '../src/compositor'
import { serveFilm } from '../src/serving'

test('a voice recorded while a film is being finished does not reach it', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-voice-'))
  try {
    const voice = join(folder, 'project/narration/one.mp3')
    await mkdir(join(voice, '..'), { recursive: true })
    await writeFile(voice, 'the first take')
    const speech = { text: 'One.', audioFile: 'narration/one.mp3', startFrame: 0 }
    const shots = [{ id: 'one', durationInFrames: 1, layers: [], speech }]
    const projectPath = join(folder, 'project')
    const ingredients = { name: 'film', shots, style: {}, players: {}, projectPath }
    const stages = join(folder, 'stages')
    await new RemotionSession(stages, 'a-skin').prepare(ingredients as unknown as FilmIngredients)
    await writeFile(voice, 'the second take')

    const staged = (await readdir(stages, { recursive: true })).find((name) => name.endsWith('one.mp3')) ?? ''
    expect(await readFile(join(stages, staged), 'utf8')).toBe('the first take')
  } finally {
    await rm(folder, { recursive: true })
  }
})

test('a picture that changed is served from another place, and one that did not stays where it is', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-serving-'))
  try {
    const drawing = join(folder, 'card.svg')
    const layer = (name: string, isKept: boolean) => ({
      name,
      mask: null,
      source: { player: 'still', files: { 'card.svg': drawing }, isKept, data: null },
    })
    const shots = [{ id: 'one', layers: [layer('own', false), layer('drawn', true)] }]
    const served = join(folder, 'public')
    const serve = async () => {
      const [shot] = await serveFilm({ shots, projectPath: folder } as unknown as FilmIngredients, served)
      return shot?.layers.map((each) => each.folder) ?? []
    }
    await writeFile(drawing, 'the first card')
    const [own, drawn] = await serve()
    await writeFile(drawing, 'the second card')
    const again = await serve()
    expect(again[0]).not.toBe(own)
    expect(again[1]).toBe(drawn)
    expect(await readFile(join(served, own ?? '', 'card.svg'), 'utf8')).toBe('the first card')
    expect(await readFile(join(served, again[0] ?? '', 'card.svg'), 'utf8')).toBe('the second card')
  } finally {
    await rm(folder, { recursive: true })
  }
})
