import { createHash } from 'node:crypto'
import { access, copyFile, mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { linkOrCopy } from '@wonderframe/cache'
import type { DrawnLayer, FilmIngredients } from '@wonderframe/core'
import { maskFile, type ServedLayer, type ServedShot } from './served'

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
  const own = source.isKept ? {} : { ...source.files }
  if (mask && 'picture' in mask) own[maskFile(mask.picture)] = mask.picture
  const folder = `${shot}/${name}/${await versionOf(own)}`
  for (const [file, from] of Object.entries(own)) await copyTo(from, join(served, folder, file))
  if (source.isKept) {
    for (const [file, from] of Object.entries(source.files)) await linkTo(from, join(served, folder, file))
  }
  return { ...layer, folder }
}

/** Changes when a file does, so that a browser never shows one it remembers. */
async function versionOf(files: Readonly<Record<string, string>>): Promise<string> {
  const hash = createHash('sha256')
  for (const [file, from] of Object.entries(files).sort()) hash.update(file).update(await readFile(from))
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
