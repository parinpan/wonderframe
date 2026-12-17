import { readdir, realpath } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Where Node finds our own packages from the repository. */
const OURS = 'node_modules/@wonderframe'

/** The engine that runs, and the contracts it was given. */
const RUNNING = [import.meta.url, import.meta.resolve('@wonderframe/core')].map((url) => fileURLToPath(url))

/**
 * Code of ours that would come from another checkout, such as the one that a Git worktree belongs to. A film made with
 * it would not be what the commit on its receipt makes.
 */
export async function codeFromElsewhere(root: string, running: readonly string[] = RUNNING): Promise<string[]> {
  const home = `${await realpath(root)}${sep}`
  const names = await readdir(join(root, OURS)).catch(() => undefined)
  if (!names) return [`${root} has no ${OURS} of its own, so Node would look for it elsewhere; run npm ci there`]
  const linked = names.map(async (name) => {
    const place = await realpath(join(root, OURS, name)).catch(
      () => `nowhere: it links to a package that is gone; run npm ci`,
    )
    return [`@wonderframe/${name}`, place] as const
  })
  const ran = running.map(async (file) => [file, await realpath(file)] as const)
  const places = await Promise.all([...ran, ...linked])
  return places.filter(([, place]) => !place.startsWith(home)).map(([name, place]) => `${name} is loaded from ${place}`)
}
