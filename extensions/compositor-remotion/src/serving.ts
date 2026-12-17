import { createHash } from 'node:crypto'
import { access, copyFile, mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { linkOrCopy } from '@wonderframe/cache'
import type { DrawnLayer, FilmIngredients } from '@wonderframe/core'
import { maskFile, type ServedLayer, type ServedShot, sourceFile } from './served'

const VERSION_LENGTH = 8

/** Puts everything a film plays in one folder, and says where each layer's files are. Serving again adds what is new. */
export async function serveFilm({ shots, projectPath }: FilmIngredients, served: string): Promise<ServedShot[]> {
  const voices = new Set(shots.flatMap(({ speech }) => speech?.audioFile ?? []))
  for (const file of voices) await copyTo(join(projectPath, file), join(served, file))
  const ready: ServedShot[] = []
  for (const shot of shots) {
    const layers: ServedLayer[] = []
    for (const layer of shot.layers) layers.push(await serveLayer(shot.id, layer, served))
    ready.push({ ...shot, layers })
  }
  return ready
}

async function serveLayer(shot: string, layer: DrawnLayer, served: string): Promise<ServedLayer> {
  const { name, source, mask } = layer
  const own = source.isKept ? [] : Object.values(source.files)
  const masks = mask && 'picture' in mask ? [mask.picture] : []
  const ready = { ...layer, folder: `${shot}/${name}/${await versionOf([...own, ...masks])}` }
  for (const picture of masks) await copyTo(picture, join(served, maskFile(ready, picture)))
  for (const [file, from] of Object.entries(source.files)) {
    await (source.isKept ? linkTo : copyTo)(from, join(served, sourceFile(ready, file)))
  }
  return ready
}

/** Changes when a file does, so that a browser never shows one it remembers. */
async function versionOf(files: readonly string[]): Promise<string> {
  const hash = createHash('sha256')
  for (const file of files) hash.update(file).update(await readFile(file))
  return hash.digest('hex').slice(0, VERSION_LENGTH)
}

async function copyTo(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true })
  await copyFile(from, to)
}

/** A second name for a file that never changes costs no space. */
async function linkTo(from: string, to: string): Promise<void> {
  if (await isThere(to)) return
  await mkdir(dirname(to), { recursive: true })
  await linkOrCopy(from, to)
}

function isThere(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  )
}
