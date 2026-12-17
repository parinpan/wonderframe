import { createHash } from 'node:crypto'
import { copyFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { linkOrCopy, WorkFolder } from '@wonderframe/cache'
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
const ENTRY_NAME_LENGTH = 16

/** Finishes one project's films in Remotion: the profile's words and film stock over the plates. */
export class RemotionSession implements CompositorSession {
  constructor(
    /** Each command stages its films in a folder of its own in here. */
    private readonly stagesFolder: string,
    private readonly skinModule: string,
  ) {}

  private stages: Promise<WorkFolder> | undefined

  boardFrames(scene: ScenePlan): readonly number[] {
    return boardFrames(scene.durationInFrames)
  }

  async prepare(ingredients: FilmIngredients): Promise<PreparedFilm> {
    const { name, cut, labels, style } = ingredients
    this.stages ??= WorkFolder.create(this.stagesFolder)
    const stage = await (await this.stages).folder(name)
    const served = join(stage, 'public')
    await mkdir(served)
    await serveAudio(ingredients, served)
    await servePlates(ingredients, served)

    const plates = Object.fromEntries(cut.shots.map(({ scene }) => [scene.id, scene.id]))
    const props: FilmProps = { cut, labels, style, plates }
    const propsFile = join(stage, 'props.json')
    await writeFile(propsFile, JSON.stringify(props))
    return new StagedFilm(served, propsFile, await this.entryFile(stage))
  }

  /** Bundling takes seconds and is cached by this file's path, so the same skin always gets the same file. */
  private async entryFile(stage: string): Promise<string> {
    const text = entryPoint(this.skinModule)
    const name = createHash('sha256').update(text).digest('hex').slice(0, ENTRY_NAME_LENGTH)
    const file = join(this.stagesFolder, '..', `entry-${name}.ts`)
    const draft = join(stage, 'entry.ts')
    await writeFile(draft, text)
    await rename(draft, file)
    return file
  }
}

/** Only the chosen profile is named here, so no other is ever bundled, and nothing about the film is. */
function entryPoint(skinModule: string): string {
  return `// Written by the compositor. Do not edit.
import { filmRoot } from '@wonderframe/compositor-remotion/film'
import { registerRoot } from 'remotion'
import skin from ${JSON.stringify(skinModule)}

registerRoot(filmRoot(skin))
`
}

/** A film with everything in place, ready to be drawn. */
class StagedFilm implements PreparedFilm {
  constructor(
    private readonly served: string,
    private readonly propsFile: string,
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
    const given = [`--props=${this.propsFile}`, `--public-dir=${this.served}`, '--log=error']
    const args = ['remotion', command, this.entry, ...details, ...given]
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

/** Copied, because a new recording is written over the old one. */
async function serveAudio({ cut, projectPath }: FilmIngredients, served: string): Promise<void> {
  const files = new Set(cut.shots.flatMap(({ speech }) => speech?.audioFile ?? []))
  for (const file of files) {
    await mkdir(join(served, file, '..'), { recursive: true })
    await copyFile(join(projectPath, file), join(served, file))
  }
}

async function linkIfThere(from: string, to: string): Promise<void> {
  try {
    await linkOrCopy(from, to)
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
}
