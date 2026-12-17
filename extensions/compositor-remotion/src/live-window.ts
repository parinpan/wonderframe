import { randomUUID } from 'node:crypto'
import { rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { FilmInProgress, PreviewWindow } from '@wonderframe/core'
import type { LiveFilmProps } from './latest'
import { remotion, type StagedFiles } from './run'
import { LIVE_FILM } from './served'
import { serveFilm } from './serving'

/** Remotion's own studio, playing a film that is still being made. */
export class LiveWindow implements PreviewWindow {
  readonly closed: Promise<void>

  private constructor(private readonly files: StagedFiles) {
    this.closed = remotion('studio', files, [])
  }

  static async open(film: FilmInProgress, files: StagedFiles): Promise<LiveWindow> {
    await writeFile(files.propsFile, await serve(film, files.served))
    return new LiveWindow(files)
  }

  async show(film: FilmInProgress): Promise<void> {
    const { served } = this.files
    const text = await serve(film, served)
    const draft = join(dirname(served), `${randomUUID()}.json`)
    await writeFile(draft, text)
    await rename(draft, join(served, LIVE_FILM))
  }
}

/** Everything is in place before the film that needs it is. */
async function serve(film: FilmInProgress, served: string): Promise<string> {
  const { durationInFrames, style, problems } = film
  const props: LiveFilmProps = { durationInFrames, style, problems, shots: await serveFilm(film, served) }
  return JSON.stringify(props)
}
