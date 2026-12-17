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

/**
 * Plays a film while it is being made. It opens at once with whatever was drawn before, follows every edit to the
 * project's files, and draws what is missing in the background, the quickest pictures first.
 */
export class LivePreview {
  private last: FilmInProgress | undefined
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
    this.last = await studio.asItStands(await studio.compileFromKept())
    const window = await studio.openWindow(this.last)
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
        await Promise.race([this.follow(window, signal), aborted(signal)])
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

  /** Shows the files as they are now, then draws until nothing is missing or something is edited. */
  private async follow(window: PreviewWindow, signal: AbortSignal): Promise<void> {
    try {
      const studio = this.openStudio()
      const show = async (cut: Cut) => {
        const film = await studio.asItStands(cut)
        if (!signal.aborted) await this.show(window, film)
      }
      const known = await studio.compileFromKept()
      await show(known)
      const cut = isGuess(known) ? await studio.compile() : known
      await this.showWhile(studio.improve(cut, signal), () => show(cut), signal)
    } catch (error) {
      if (signal.aborted || !this.last) return
      const why = error instanceof Error ? error.message : String(error)
      await this.show(window, { ...this.last, problems: [`This is how it was before the last edit. ${why}`] })
    }
  }

  private async showWhile(drawing: Promise<void>, show: () => Promise<void>, signal: AbortSignal): Promise<void> {
    let isDrawing = true
    const finished = drawing
      .catch(() => undefined)
      .then(() => {
        isDrawing = false
      })
    while (isDrawing && !signal.aborted) {
      await Promise.race([finished, wait(REFRESH_MS)])
      await show()
    }
    await drawing
  }

  private async show(window: PreviewWindow, film: FilmInProgress): Promise<void> {
    this.last = film
    const reopen = [...this.needReopening].map((file) => `${file} changed; open the preview again to see it`)
    await window.show({ ...film, problems: [...reopen, ...film.problems] })
  }

  private watchFiles(): FSWatcher {
    let settling: NodeJS.Timeout | undefined
    return watch(this.projectPath, { recursive: true }, (_, file) => {
      if (file && LOADED_ONCE.test(file)) this.needReopening.add(file)
      clearTimeout(settling)
      settling = setTimeout(() => this.edited.abort(), SETTLE_MS)
    })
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
