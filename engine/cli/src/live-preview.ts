import { type FSWatcher, watch } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import type { Cut, FilmInProgress, PreviewWindow } from '@wonderframe/core'
import type { Studio } from './studio'

/** How often new pictures are looked for while they are drawn. */
const REFRESH_MS = 1000
/** Editors write a file in several steps. */
const SETTLE_MS = 100
/** Files that are loaded once, when the preview opens. */
const LOADED_ONCE = /^project\.json$|\.tsx?$/
/** Files that Finder and editors leave beside others. */
const HIDDEN = /(^|\/)\.[^/]*$/

/**
 * Plays a film while it is being made. It opens at once with whatever was drawn before, follows every edit to the
 * project's files, and draws what is missing in the background, the quickest pictures first.
 */
export class LivePreview {
  /** What the window says now. */
  private said: readonly string[] = []
  /** Whatever the window does, one thing after another, so that an older version never lands on a newer one. */
  private turn: Promise<unknown> = Promise.resolve()
  private readonly needReopening = new Set<string>()
  /** Aborted by the next edit. */
  private edited = new AbortController()

  constructor(
    private readonly projectPath: string,
    /** A new one for each edit, because a studio reads every file once. */
    private readonly openStudio: () => Studio,
  ) {}

  /** Resolves when the person closes the window. */
  async run(): Promise<void> {
    const studio = this.openStudio()
    const film = await studio.asItStands(await studio.compileFromKept())
    const window = await studio.openWindow(film)
    const watcher = this.watchFiles()
    let isOpen = true
    const closed = window.closed.finally(() => {
      isOpen = false
      this.edited.abort()
    })
    const following = (async () => {
      while (isOpen) {
        this.edited = new AbortController()
        const { signal } = this.edited
        void this.follow(window, signal)
        await aborted(signal)
      }
    })()
    try {
      await closed
      await following
    } finally {
      watcher.close()
    }
  }

  /** Shows the files as they are now, then draws until nothing is missing or something is edited. Never fails. */
  private async follow(window: PreviewWindow, signal: AbortSignal): Promise<void> {
    let studio: Studio
    let known: Cut
    try {
      studio = this.openStudio()
      known = await studio.compileFromKept()
    } catch (error) {
      return this.say(window, [`This is how it was before the last edit. ${messageOf(error)}`], signal)
    }
    const showOne = async (cut: Cut) => this.show(window, await studio.asItStands(cut), signal)
    const show = (cut: Cut) => this.isShown(showOne(cut), window, signal)
    await show(known)
    try {
      const cut = isGuess(known) ? await studio.compile(signal) : known
      await this.showWhile(studio.improve(cut, signal), () => show(cut), signal)
    } catch (error) {
      if (signal.aborted) return
      console.error(messageOf(error))
      const [first = ''] = messageOf(error).split('\n', 1)
      await this.say(
        window,
        [`Not everything could be drawn, and the terminal says more. ${first}`, ...this.said],
        signal,
      )
    }
  }

  /** Says so in the window when something cannot be shown. */
  private async isShown(showing: Promise<void>, window: PreviewWindow, signal: AbortSignal): Promise<boolean> {
    try {
      await showing
      return true
    } catch (error) {
      await this.say(window, [`What is new cannot be shown yet. ${messageOf(error)}`], signal)
      return false
    }
  }

  /** Keeps showing what there is. One that fails is tried again, since a file may be missing for only a moment. */
  private async showWhile(drawing: Promise<void>, show: () => Promise<boolean>, signal: AbortSignal): Promise<void> {
    let isDrawing = true
    const finished = drawing
      .catch(() => undefined)
      .then(() => {
        isDrawing = false
      })
    let isShown = false
    while ((isDrawing || !isShown) && !signal.aborted) {
      await Promise.race(isDrawing ? [finished, wait(REFRESH_MS)] : [wait(REFRESH_MS)])
      const isLast = !isDrawing
      isShown = (await show()) && isLast
    }
    await drawing
  }

  private show(window: PreviewWindow, film: FilmInProgress, signal: AbortSignal): Promise<void> {
    const problems = [...this.reopening(), ...film.problems]
    return this.inTurn(signal, async () => {
      await window.show({ ...film, problems })
      this.said = film.problems
    })
  }

  /** Keeps the film that is there. If the window cannot even do that, only the terminal is left. */
  private async say(window: PreviewWindow, problems: readonly string[], signal: AbortSignal): Promise<void> {
    const telling = this.inTurn(signal, () => window.tell([...this.reopening(), ...problems]))
    await telling.catch((error) => console.error([...problems, messageOf(error)].join('\n')))
  }

  /** What an edit made useless is dropped, even when it was already waiting. */
  private inTurn(signal: AbortSignal, work: () => Promise<void>): Promise<void> {
    const turn = this.turn.then(() => (signal.aborted ? undefined : work()))
    this.turn = turn.catch(() => undefined)
    return turn
  }

  private reopening(): string[] {
    return [...this.needReopening].map((what) => `${what} changed; open the preview again to see it`)
  }

  private watchFiles(): FSWatcher {
    let settling: NodeJS.Timeout | undefined
    const watcher = watch(this.projectPath, { recursive: true }, (_, file) => {
      if (file && HIDDEN.test(file)) return
      if (file && LOADED_ONCE.test(file)) this.needReopening.add(file)
      clearTimeout(settling)
      settling = setTimeout(() => this.edited.abort(), SETTLE_MS)
    })
    return watcher.on('error', ({ message }) => console.error(`edits are no longer noticed: ${message}`))
  }
}

/** Something follows a part whose place nobody has measured yet, so what it does is not known. */
function isGuess({ shots }: Cut): boolean {
  return shots.some(({ wanted }) => Object.keys(wanted).length > 0)
}

function aborted(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }))
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
