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

/** Where a file of a layer's source is served. */
export function sourceFile({ folder }: Pick<ServedLayer, 'folder'>, name: string): string {
  return `${folder}/source/${name}`
}

/** A mask's picture is kept apart, so that it never takes the place of a picture. Its ending says what it is. */
export function maskFile({ folder }: Pick<ServedLayer, 'folder'>, picture: string): string {
  return `${folder}/mask${/\.[A-Za-z]+$/.exec(picture)?.[0] ?? ''}`
}
