import { createHash } from 'node:crypto'
import { copyFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { linkOrCopy, WorkFolder } from '@wonderframe/cache'
import type { CompositorSession, FilmIngredients, PreparedFilm } from '@wonderframe/core'
import type { FilmProps } from './film-video'
import { maskFile, servedName } from './layers'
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

  boardFrames(durationInFrames: number): readonly number[] {
    return boardFrames(durationInFrames)
  }

  async prepare(ingredients: FilmIngredients): Promise<PreparedFilm> {
    const { name, durationInFrames, shots, style } = ingredients
    this.stages ??= WorkFolder.create(this.stagesFolder)
    const stage = await (await this.stages).folder(name)
    const served = join(stage, 'public')
    await mkdir(served)
    await serveAudio(ingredients, served)
    await serveLayers(ingredients, served)

    const props: FilmProps = { durationInFrames, shots, style }
    const propsFile = join(stage, 'props.json')
    await writeFile(propsFile, JSON.stringify(props))
    return new StagedFilm(served, propsFile, await this.entryFile(stage, playersFor(ingredients)))
  }

  /** Bundling takes seconds and is cached by this file's path, so the same parts always get the same file. */
  private async entryFile(stage: string, players: FilmIngredients['players']): Promise<string> {
    const text = entryPoint(this.skinModule, players)
    const name = createHash('sha256').update(text).digest('hex').slice(0, ENTRY_NAME_LENGTH)
    const file = join(this.stagesFolder, '..', `entry-${name}.ts`)
    const draft = join(stage, 'entry.ts')
    await writeFile(draft, text)
    await rename(draft, file)
    return file
  }
}

/** Players that came with a kind of layer, and that this film needs. */
function playersFor({ shots, players }: FilmIngredients): FilmIngredients['players'] {
  const needed = new Set(shots.flatMap(({ layers }) => layers.map(({ source }) => source.player)))
  return Object.fromEntries(Object.entries(players).filter(([name]) => needed.has(name)))
}

/** Only what the film uses is named here, so nothing else is ever bundled, and nothing about the film is. */
function entryPoint(skinModule: string, players: FilmIngredients['players']): string {
  const found = Object.entries(players).sort(([one], [other]) => one.localeCompare(other))
  const imports = found.map(([, file], index) => `import player${index} from ${JSON.stringify(file)}\n`)
  const named = found.map(([name], index) => `${JSON.stringify(name)}: player${index}`)
  return `// Written by the compositor. Do not edit.
import { filmRoot } from '@wonderframe/compositor-remotion/film'
import { registerRoot } from 'remotion'
import skin from ${JSON.stringify(skinModule)}
${imports.join('')}
registerRoot(filmRoot(skin, { ${named.join(', ')} }))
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

async function serveLayers({ shots }: FilmIngredients, served: string): Promise<void> {
  for (const { id, layers } of shots) {
    for (const { name, source, mask } of layers) {
      const folder = join(served, servedName(id, name, ''))
      for (const [file, from] of Object.entries(source.files)) await serve(from, join(folder, file), source.isKept)
      if (mask && 'picture' in mask) await serve(mask.picture, join(folder, maskFile(mask.picture)), false)
    }
  }
}

/** A second name for a file that never changes costs no space. Any other is copied, as it is now. */
async function serve(from: string, to: string, isKept: boolean): Promise<void> {
  await mkdir(dirname(to), { recursive: true })
  await (isKept ? linkOrCopy(from, to) : copyFile(from, to))
}

/** Every voice, from the project's folder. */
async function serveAudio({ shots, projectPath }: FilmIngredients, served: string): Promise<void> {
  const files = new Set(shots.flatMap(({ speech }) => speech?.audioFile ?? []))
  for (const file of files) await serve(join(projectPath, file), join(served, file), false)
}
