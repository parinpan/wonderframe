import { createHash } from 'node:crypto'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { WorkFolder } from '@wonderframe/cache'
import type {
  CompositorSession,
  FilmIngredients,
  FilmInProgress,
  MadeFrom,
  PreparedFilm,
  PreviewWindow,
} from '@wonderframe/core'
import type { FilmProps } from './film-video'
import { LiveWindow } from './live-window'
import { filmMadeFrom } from './made-from'
import { type RemotionCommand, remotion, type StagedFiles } from './run'
import { serveFilm } from './serving'
import { boardFrames } from './storyboard-frames'

const ENTRY_NAME_LENGTH = 16

/** What the entry file registers: a finished film, or one that changes while it plays. */
type Root = 'filmRoot' | 'liveFilmRoot'

/** Finishes one project's films in Remotion: the profile's words and film stock over the plates. */
export class RemotionSession implements CompositorSession {
  constructor(
    /** Each command stages its films in a folder of its own in here. */
    private readonly stagesFolder: string,
    private readonly skinModule: string,
    /** The repository. */
    private readonly root: string,
  ) {}

  private stages: Promise<WorkFolder> | undefined

  boardFrames(durationInFrames: number): readonly number[] {
    return boardFrames(durationInFrames)
  }

  async prepare(ingredients: FilmIngredients): Promise<PreparedFilm> {
    const { stage, served } = await this.stageFor(ingredients)
    const { durationInFrames, style } = ingredients
    const props: FilmProps = { durationInFrames, style, shots: await serveFilm(ingredients, served) }
    const propsFile = join(stage, 'props.json')
    await writeFile(propsFile, JSON.stringify(props))
    const entry = await this.entryFile(stage, 'filmRoot', playersFor(ingredients))
    return new StagedFilm({ entry, propsFile, served })
  }

  madeFrom(ingredients: FilmIngredients): Promise<MadeFrom> {
    const players = Object.values(playersFor(ingredients))
    const { family } = ingredients.style.type
    return filmMadeFrom({ root: this.root, skin: this.skinModule, players, family })
  }

  async preview(film: FilmInProgress): Promise<PreviewWindow> {
    const { stage, served } = await this.stageFor(film)
    // Every player on offer, because the next edit may need another.
    const entry = await this.entryFile(stage, 'liveFilmRoot', film.players)
    return LiveWindow.open(film, { entry, propsFile: join(stage, 'props.json'), served })
  }

  private async stageFor({ name }: FilmIngredients): Promise<{ stage: string; served: string }> {
    this.stages ??= WorkFolder.create(this.stagesFolder)
    const stage = await (await this.stages).folder(name)
    const served = join(stage, 'public')
    await mkdir(served)
    return { stage, served }
  }

  /** Bundling takes seconds and is cached by this file's path, so the same parts always get the same file. */
  private async entryFile(stage: string, root: Root, players: FilmIngredients['players']): Promise<string> {
    const text = entryPoint(this.skinModule, root, players)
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
function entryPoint(skinModule: string, root: Root, players: FilmIngredients['players']): string {
  const found = Object.entries(players).sort(([one], [other]) => one.localeCompare(other))
  const imports = found.map(([, file], index) => `import player${index} from ${JSON.stringify(file)}\n`)
  const named = found.map(([name], index) => `${JSON.stringify(name)}: player${index}`)
  return `// Written by the compositor. Do not edit.
import { ${root} } from '@wonderframe/compositor-remotion/film'
import { registerRoot } from 'remotion'
import skin from ${JSON.stringify(skinModule)}
${imports.join('')}
registerRoot(${root}(skin, { ${named.join(', ')} }))
`
}

/** A film with everything in place, ready to be drawn. */
class StagedFilm implements PreparedFilm {
  constructor(private readonly files: StagedFiles) {}

  video(file: string): Promise<void> {
    return this.remotion('render', ['film', file])
  }

  still(file: string, frame: number): Promise<void> {
    return this.remotion('still', ['film', file, `--frame=${frame}`])
  }

  storyboard(file: string): Promise<void> {
    return this.remotion('still', ['storyboard', file])
  }

  private remotion(command: RemotionCommand, details: readonly string[]): Promise<void> {
    return remotion(command, this.files, details)
  }
}
