import { link, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Cut, type Profile, plateName, type Survey } from '@wonderframe/core/production'
import { run } from '../run'

export interface FilmIngredients {
  /** Names the folder these are served from. */
  readonly name: string
  readonly cut: Cut
  readonly surveys: readonly Survey[]
  readonly profile: Profile
  /** Where each shot's plates are, by shot id. */
  readonly plateFolders: Readonly<Record<string, string>>
  /** Audio paths in the cut are relative to here. */
  readonly productionPath: string
}

interface CompositorSettings {
  readonly studioPath: string
  readonly stageFolder: string
}

/** Finishes a film in Remotion: captions, labels, sound and film stock over the plates. */
export class RemotionCompositor {
  constructor(private readonly settings: CompositorSettings) {}

  async prepare(ingredients: FilmIngredients): Promise<PreparedFilm> {
    const { name, cut, surveys, profile } = ingredients
    const served = join(this.settings.stageFolder, name)
    await rm(served, { recursive: true, force: true })
    await serveAudio(ingredients, served)
    await servePlates(ingredients, served)

    const plates = Object.fromEntries(cut.shots.map(({ scene }) => [scene.id, scene.id]))
    const propsFile = `${served}.json`
    await writeFile(propsFile, JSON.stringify({ cut, surveys, profile, plates }))
    return new PreparedFilm(this.settings.studioPath, served, propsFile)
  }
}

/** A film with everything in place, ready to be drawn. */
export class PreparedFilm {
  constructor(
    private readonly studioPath: string,
    private readonly served: string,
    private readonly propsFile: string,
  ) {}

  video(file: string): Promise<void> {
    return this.draw('render', 'production', file)
  }

  still(file: string, frame: number): Promise<void> {
    return this.draw('still', 'production', file, [`--frame=${frame}`])
  }

  storyboard(file: string): Promise<void> {
    return this.draw('still', 'storyboard', file)
  }

  private draw(
    command: 'render' | 'still',
    composition: 'production' | 'storyboard',
    file: string,
    options: readonly string[] = [],
  ): Promise<void> {
    const sources = [`--public-dir=${this.served}`, `--props=${this.propsFile}`, '--log=error']
    const args = ['remotion', command, 'src/productions.tsx', composition, file, ...sources, ...options]
    return run('npx', args, this.studioPath)
  }
}

/** Hard links cost no space, and leave the cache untouched. Stills and boards have only some of their frames. */
async function servePlates({ cut, plateFolders }: FilmIngredients, served: string): Promise<void> {
  for (const { scene } of cut.shots) {
    const from = plateFolders[scene.id] ?? ''
    const to = join(served, scene.id)
    await mkdir(to, { recursive: true })
    for (let frame = 0; frame < scene.durationInFrames; frame += 1) {
      await linkIfThere(join(from, plateName(frame)), join(to, plateName(frame)))
    }
  }
}

async function serveAudio({ cut, productionPath }: FilmIngredients, served: string): Promise<void> {
  const files = new Set(cut.shots.flatMap(({ speech }) => speech.audioFile ?? []))
  for (const file of files) {
    await mkdir(join(served, file, '..'), { recursive: true })
    await link(join(productionPath, file), join(served, file))
  }
}

async function linkIfThere(from: string, to: string): Promise<void> {
  try {
    await link(from, to)
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
}
