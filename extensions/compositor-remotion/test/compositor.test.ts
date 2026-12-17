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
    await new RemotionSession(stages, 'a-skin', stages).prepare(ingredients as unknown as FilmIngredients)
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
    expect(await readFile(join(served, own ?? '', 'source/card.svg'), 'utf8')).toBe('the first card')
    expect(await readFile(join(served, again[0] ?? '', 'source/card.svg'), 'utf8')).toBe('the second card')
  } finally {
    await rm(folder, { recursive: true })
  }
})

test('a mask never takes the place of a picture, nor is it written over one that is kept', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-serving-'))
  try {
    const [kept, mask] = [join(folder, 'kept.png'), join(folder, 'star.png')]
    await writeFile(kept, 'a kept picture')
    await writeFile(mask, 'a star')
    const source = { player: 'still', files: { 'mask.png': kept }, isKept: true, data: null }
    const shots = [{ id: 'one', layers: [{ name: 'card', mask: { picture: mask }, source }] }]
    const served = join(folder, 'public')
    const [shot] = await serveFilm({ shots, projectPath: folder } as unknown as FilmIngredients, served)
    const at = join(served, shot?.layers[0]?.folder ?? '')
    expect(await readFile(join(at, 'mask.png'), 'utf8')).toBe('a star')
    expect(await readFile(join(at, 'source/mask.png'), 'utf8')).toBe('a kept picture')
    expect(await readFile(kept, 'utf8')).toBe('a kept picture')
  } finally {
    await rm(folder, { recursive: true })
  }
})

test('only players that a film needs are bundled with it', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-entry-'))
  try {
    const source = { player: 'yard/globe', files: {}, isKept: true, data: null }
    const shots = [{ id: 'one', layers: [{ name: 'globe', mask: null, source }] }]
    const players = { 'yard/globe': '/yard/globe.tsx', 'yard/hedge': '/yard/hedge.tsx' }
    const film = { name: 'film', shots, style: {}, players, projectPath: folder }
    await new RemotionSession(join(folder, 'stages'), '/a-skin.tsx', folder).prepare(film as unknown as FilmIngredients)
    const entry = (await readdir(folder)).find((name) => name.startsWith('entry-')) ?? ''
    const text = await readFile(join(folder, entry), 'utf8')
    expect(text).toContain('"/yard/globe.tsx"')
    expect(text).not.toContain('hedge')
    expect(text).toContain('import { filmRoot }')
  } finally {
    await rm(folder, { recursive: true })
  }
})

test('no two layers share a place, even when their files have the same names', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-serving-'))
  try {
    const layer = (name: string) => {
      const source = { player: 'frames', files: { '0000.png': join(folder, name) }, isKept: true, data: null }
      return { name, mask: null, source }
    }
    for (const name of ['near', 'far']) await writeFile(join(folder, name), name)
    const shots = ['one', 'two'].map((id) => ({ id, layers: [layer('near'), layer('far')] }))
    const film = { shots, projectPath: folder } as unknown as FilmIngredients
    const folders = (await serveFilm(film, join(folder, 'public'))).flatMap(({ layers }) =>
      layers.map((each) => each.folder),
    )
    expect(new Set(folders).size).toBe(4)
  } finally {
    await rm(folder, { recursive: true })
  }
})
