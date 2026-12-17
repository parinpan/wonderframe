import type { FilmInProgress } from '@wonderframe/core'
import { staticFile } from 'remotion'
import type { FilmProps } from './film-video'
import { LIVE_FILM } from './served'

/** A film as it is at one moment while it is being made. */
export interface LiveFilmProps extends FilmProps, Pick<FilmInProgress, 'problems'> {}

const LOOK_EVERY_MS = 250

/** The latest film, for the window's own parts and for the film in it, which React keeps apart. */
export class Latest {
  private text = ''
  private readonly listeners = new Set<() => void>()

  constructor(private film: LiveFilmProps) {}

  readonly read = (): LiveFilmProps => this.film

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Looks again and again until it is told to stop. */
  follow(): () => void {
    this.look()
    const timer = setInterval(() => this.look(), LOOK_EVERY_MS)
    return () => clearInterval(timer)
  }

  private async look(): Promise<void> {
    const answer = await fetch(staticFile(LIVE_FILM), { cache: 'no-store' }).catch(() => undefined)
    const text = answer?.ok ? await answer.text() : this.text
    if (text === this.text) return
    this.text = text
    this.film = JSON.parse(text)
    for (const listener of this.listeners) listener()
  }
}
