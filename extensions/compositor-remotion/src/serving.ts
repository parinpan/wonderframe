import { createHash, randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { linkOrCopy } from '@wonderframe/cache'
import type { DrawnLayer, FilmIngredients, Speech } from '@wonderframe/core'
import { maskFile, type ServedLayer, type ServedShot, sourceFile } from './served'

const VERSION_LENGTH = 8

/** Puts everything a film plays in one folder, and says where each layer's files are. Serving again adds what is new. */
export async function serveFilm({ shots, projectPath }: FilmIngredients, served: string): Promise<ServedShot[]> {
  const ready: ServedShot[] = []
  for (const shot of shots) {
    const layers: ServedLayer[] = []
    for (const layer of shot.layers) layers.push(await serveLayer(shot.id, layer, served))
    ready.push({ ...shot, layers, speech: await serveVoice(shot.speech, projectPath, served) })
  }
  return ready
}

async function serveVoice(speech: Speech | null, projectPath: string, served: string): Promise<Speech | null> {
  if (!speech?.audioFile) return speech
  const voice = await readFile(join(projectPath, speech.audioFile))
  const audioFile = `${versionOf([[speech.audioFile, voice]])}/${speech.audioFile}`
  await put(voice, join(served, audioFile))
  return { ...speech, audioFile }
}

async function serveLayer(shot: string, layer: DrawnLayer, served: string): Promise<ServedLayer> {
  const { name, source, mask } = layer
  const own = source.isKept ? [] : await contentsOf(Object.entries(source.files))
  const masks = await contentsOf(mask && 'picture' in mask ? [[mask.picture, mask.picture]] : [])
  const ready = { ...layer, folder: `${shot}/${name}/${versionOf([...own, ...masks])}` }
  for (const [picture, bytes] of masks) await put(bytes, join(served, maskFile(ready, picture)))
  for (const [file, bytes] of own) await put(bytes, join(served, sourceFile(ready, file)))
  if (source.isKept) {
    for (const [file, from] of Object.entries(source.files)) await linkTo(from, join(served, sourceFile(ready, file)))
  }
  return ready
}

type Contents = readonly (readonly [name: string, bytes: Uint8Array])[]

/** Read once, so that what is served is what its version was worked out from, even if somebody is saving it. */
function contentsOf(files: readonly (readonly [name: string, path: string])[]): Promise<Contents> {
  return Promise.all(files.map(async ([name, path]) => [name, await readFile(path)] as const))
}

/** Changes when a file does, so that a browser never shows or plays one it remembers. */
function versionOf(files: Contents): string {
  const hash = createHash('sha256')
  for (const [name, bytes] of files) hash.update(name).update(bytes)
  return hash.digest('hex').slice(0, VERSION_LENGTH)
}

/** The path names a version, so whatever is there already is the same. It appears all at once. */
async function put(bytes: Uint8Array, to: string): Promise<void> {
  if (await isThere(to)) return
  await mkdir(dirname(to), { recursive: true })
  const draft = `${to}.${randomUUID()}`
  await writeFile(draft, bytes)
  await rename(draft, to)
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
