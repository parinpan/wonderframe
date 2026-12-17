import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FilmIngredients } from '@wonderframe/core'
import { expect, test } from 'vitest'
import { RemotionSession } from '../src/compositor'

test('a voice recorded while a film is being finished does not reach it', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-voice-'))
  try {
    const voice = join(folder, 'project/narration/one.mp3')
    await mkdir(join(voice, '..'), { recursive: true })
    await writeFile(voice, 'the first take')
    const scene = { id: 'one', durationInFrames: 1 }
    const cut = { shots: [{ scene, speech: { text: 'One.', audioFile: 'narration/one.mp3', startFrame: 0 } }] }
    const projectPath = join(folder, 'project')
    const ingredients = { name: 'film', cut, labels: {}, style: {}, plateFolders: {}, projectPath }
    const stages = join(folder, 'stages')
    await new RemotionSession(stages, 'a-skin').prepare(ingredients as unknown as FilmIngredients)
    await writeFile(voice, 'the second take')

    const staged = (await readdir(stages, { recursive: true })).find((name) => name.endsWith('one.mp3')) ?? ''
    expect(await readFile(join(stages, staged), 'utf8')).toBe('the first take')
  } finally {
    await rm(folder, { recursive: true })
  }
})
