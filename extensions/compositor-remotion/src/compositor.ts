import { link, mkdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  type CompositorSession,
  type FilmIngredients,
  type PreparedFilm,
  plateName,
  type ScenePlan,
} from '@wonderframe/core'
import type { FilmProps } from './film-video'
import { run } from './run'
import { boardFrames } from './storyboard-frames'

const PACKAGE = resolve(import.meta.dirname, '..')

/** Finishes one project's films in Remotion: the profile's words and film stock over the plates. */
export class RemotionSession implements CompositorSession {
  constructor(
    private readonly stageFolder: string,
    private readonly skinModule: string,
  ) {}

  boardFrames(scene: ScenePlan): readonly number[] {
    return boardFrames(scene.durationInFrames)
  }

  async prepare(ingredients: FilmIngredients): Promise<PreparedFilm> {
    const { name, cut, surveys, style } = ingredients
    const stage = join(this.stageFolder, name)
    const served = join(stage, 'public')
    await rm(stage, { recursive: true, force: true })
    await serveAudio(ingredients, served)
    await servePlates(ingredients, served)

    const plates = Object.fromEntries(cut.shots.map(({ scene }) => [scene.id, scene.id]))
    const props: FilmProps = { cut, surveys, style, plates }
    await writeFile(join(stage, 'props.json'), JSON.stringify(props))
    const entry = join(stage, 'entry.ts')
    await writeFile(entry, entryPoint(this.skinModule))
    return new StagedFilm(served, entry)
  }
}

/** Only the chosen profile is named here, so no other is ever bundled. */
function entryPoint(skinModule: string): string {
  return `// Written for one render. Do not edit.
import { filmRoot } from '@wonderframe/compositor-remotion/film'
import { registerRoot } from 'remotion'
import props from './props.json'
import skin from ${JSON.stringify(skinModule)}

registerRoot(filmRoot(skin, props))
`
}

/** A film with everything in place, ready to be drawn. */
class StagedFilm implements PreparedFilm {
  constructor(
    private readonly served: string,
    private readonly entry: string,
  ) {}

  video(file: string): Promise<void> {
    return this.remotion('render', ['film', file])
  }

  still(file: string, frame: number): Promise<void> {
    return this.remotion('still', ['film', file, `--frame=${frame}`])
  }

  storyboard(file: string): Promise<void> {
    return this.remotion('still', ['storyboard', file])
  }

  preview(): Promise<void> {
    return this.remotion('studio', [])
  }

  private remotion(command: 'render' | 'still' | 'studio', details: readonly string[]): Promise<void> {
    const args = ['remotion', command, this.entry, ...details, `--public-dir=${this.served}`, '--log=error']
    return run('npx', args, PACKAGE)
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

async function serveAudio({ cut, projectPath }: FilmIngredients, served: string): Promise<void> {
  const files = new Set(cut.shots.flatMap(({ speech }) => speech?.audioFile ?? []))
  for (const file of files) {
    await mkdir(join(served, file, '..'), { recursive: true })
    await link(join(projectPath, file), join(served, file))
  }
}

async function linkIfThere(from: string, to: string): Promise<void> {
  try {
    await link(from, to)
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
}
