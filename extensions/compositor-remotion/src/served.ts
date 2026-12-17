import type { DrawnLayer, FilmShot } from '@wonderframe/core'

/** A layer, and where its files are served. The folder's name changes when a file in it does. */
export interface ServedLayer extends DrawnLayer {
  readonly folder: string
}

/** Where a live film is, beside its pictures. Written again whenever anything changes. */
export const LIVE_FILM = 'film.json'

export interface ServedShot extends Omit<FilmShot, 'layers'> {
  readonly layers: readonly ServedLayer[]
}

/** What a mask's own picture is called among the files of its layer. Its ending says what it is. */
export function maskFile(picture: string): string {
  return `mask${/\.[a-z]+$/.exec(picture)?.[0] ?? ''}`
}
