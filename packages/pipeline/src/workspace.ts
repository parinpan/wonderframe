import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type FactSheet, FactSheetSchema, type NarrationTrack, NarrationTrackSchema } from '@wonderframe/core'
import type { FilmDefinition } from '@wonderframe/film/cut'
import type { StageEpisode } from '@wonderframe/stage/episode'

const root = resolve(import.meta.dirname, '../../..')

export const workspace = {
  root,
  assets: join(root, 'packages/assets'),
  film: join(root, 'packages/film'),
  studio: join(root, 'studio'),
  episodes: join(root, 'episodes'),
  packages: join(root, 'packages'),
  productions: join(root, 'productions'),
  library: join(root, 'packages/library'),
  /** Plates, surveys and other things that can be made again. */
  cache: join(root, '.wonderframe'),
  output: join(root, 'out'),
} as const

/** An episode's folder and the files every pipeline step agrees on. */
export class EpisodeFolder {
  readonly path: string

  constructor(readonly id: string) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" is not an episode id`)
    this.path = join(workspace.episodes, id)
  }

  get narrationFile(): string {
    return join(this.path, 'narration.json')
  }

  async episode(): Promise<StageEpisode> {
    const module: { episode: StageEpisode } = await import(pathToFileURL(join(this.path, 'episode.ts')).href)
    return module.episode
  }

  /** Film cuts live beside the episode, one per file, named after the file. */
  async film(filmId: string): Promise<FilmDefinition> {
    if (!/^[a-z][a-z0-9-]*$/.test(filmId)) throw new Error(`"${filmId}" is not a film id`)
    const module: Record<string, FilmDefinition> = await import(pathToFileURL(join(this.path, `${filmId}.ts`)).href)
    const film = Object.values(module).find(({ id }) => id === filmId)
    if (!film) throw new Error(`${this.id}/${filmId}.ts does not export a film called "${filmId}"`)
    return film
  }

  async facts(): Promise<FactSheet> {
    return FactSheetSchema.parse(JSON.parse(await readFile(join(this.path, 'facts.json'), 'utf8')))
  }

  async narration(): Promise<NarrationTrack | null> {
    try {
      return NarrationTrackSchema.parse(JSON.parse(await readFile(this.narrationFile, 'utf8')))
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null
      throw error
    }
  }
}
