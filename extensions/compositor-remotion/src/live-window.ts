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

  private constructor(
    private readonly files: StagedFiles,
    /** Everything it plays is served, and never read from the project again. */
    private shown: LiveFilmProps,
  ) {
    this.closed = remotion('studio', files, [])
  }

  static async open(film: FilmInProgress, files: StagedFiles): Promise<LiveWindow> {
    const props = await serve(film, files.served)
    await writeFile(files.propsFile, JSON.stringify(props))
    return new LiveWindow(files, props)
  }

  async show(film: FilmInProgress): Promise<void> {
    await this.play(await serve(film, this.files.served))
  }

  tell(problems: readonly string[]): Promise<void> {
    return this.play({ ...this.shown, problems })
  }

  private async play(props: LiveFilmProps): Promise<void> {
    const { served } = this.files
    const draft = join(dirname(served), `${randomUUID()}.json`)
    await writeFile(draft, JSON.stringify(props))
    await rename(draft, join(served, LIVE_FILM))
    this.shown = props
  }
}

/** Everything is in place before the film that needs it is. */
async function serve(film: FilmInProgress, served: string): Promise<LiveFilmProps> {
  const { durationInFrames, style, problems } = film
  return { durationInFrames, style, problems, shots: await serveFilm(film, served) }
}
