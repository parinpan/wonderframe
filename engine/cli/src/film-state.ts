import { readFile } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'
import type {
  Catalogue,
  CompositorSession,
  DrawnLayer,
  FilmIngredients,
  FilmShot,
  ResourceOwner,
  UsedPackage,
} from '@wonderframe/core'
import { type FilmState, hashOfBytes, hashOfData, type LayerLock } from './film-lock'
import type { Commission } from './layer-work'
import { DEFINITION, RESOURCES } from './resource-library'

export interface LockedParts {
  readonly id: string
  readonly root: string
  /** Everything the compositor would be given, but for pictures that a renderer has still to draw. */
  readonly film: FilmIngredients
  readonly compositor: { readonly id: string; readonly session: CompositorSession }
  /** By shot, what has to be drawn. */
  readonly commissions: Readonly<Record<string, readonly Commission[]>>
  /** Everything that the film names, and what that is made of. */
  readonly catalogue: Catalogue
  readonly packages: readonly UsedPackage[]
  /** Whose resources the film may use. */
  readonly owners: readonly ResourceOwner[]
}

/** Whatever here cannot say what it makes pictures from. Without that, nobody could hold a film to anything. */
export function silent({ commissions, compositor }: Pick<LockedParts, 'commissions' | 'compositor'>): string[] {
  const artists = Object.values(commissions).flatMap((all) => all.map(({ artist }) => artist))
  const mute = artists.filter(({ work }) => !work.session.madeFrom).map(({ id }) => id)
  return [...new Set([...mute, ...(compositor.session.madeFrom ? [] : [compositor.id])])].map(cannotSay)
}

/** What files came to, by their path from the repository. */
type Hashes = Record<string, string>

/**
 * What a film is made from, worked out without drawing it. Asking again reads the film's own files and the compositor's
 * again. A renderer answers from the copies that it draws from.
 */
export async function stateOf(parts: LockedParts): Promise<FilmState> {
  const { id, film, compositor, packages } = parts
  const files: Hashes = {}
  const tools: Record<string, string> = {}
  const users: Record<string, string[]> = {}
  const use = (by: string, its: Hashes) => {
    Object.assign(files, its)
    users[by] = [...(users[by] ?? []), ...Object.keys(its)]
  }

  const shots: FilmState['shots'] = {}
  for (const shot of film.shots) {
    const voice = shot.speech?.audioFile ? await hashesOf([join(film.projectPath, shot.speech.audioFile)], parts) : {}
    use(shot.id, voice)
    const layers: Record<string, LayerLock> = {}
    for (const layer of shot.layers) {
      const commission = parts.commissions[shot.id]?.find((each) => each.layer.name === layer.name)
      const made = commission ? await drawnLayer(commission) : await givenLayer(layer, parts)
      const own = { ...made.files, ...(await hashesOf(maskOf(layer), parts)) }
      use(`${shot.id}/${layer.name}`, own)
      Object.assign(tools, made.tools)
      layers[layer.name] = { plan: made.plan, look: made.look, files: hashOfData(own) }
    }
    shots[shot.id] = { words: hashOfData([arrangementOf(shot, parts), voice]), layers }
  }

  if (!compositor.session.madeFrom) throw new Error(cannotSay(compositor.id))
  const finish = await compositor.session.madeFrom(film)
  use('finish', { ...finish.files })
  return {
    film: id,
    shots,
    finish: {
      style: hashOfData([film.style, film.durationInFrames, finish.told]),
      files: hashOfData(finish.files),
    },
    files,
    tools: { ...tools, ...finish.tools },
    resources: await resourcesIn(parts, files),
    packages: Object.fromEntries(packages.map(({ name, version }) => [name, version])),
    users,
  }
}

interface MadeLayer extends Omit<LayerLock, 'files'> {
  readonly files: Hashes
  readonly tools: Readonly<Record<string, string>>
}

async function drawnLayer({ artist, drawing }: Commission): Promise<MadeLayer> {
  const { session } = artist.work
  if (!session.madeFrom) throw new Error(cannotSay(artist.id))
  const { told, files, tools } = await session.madeFrom(drawing, 'final')
  const forms = Object.entries(drawing.assets).map(([id, { form }]) => [id, form])
  return {
    plan: hashOfData([drawing.kind, drawing.plan, forms]),
    look: hashOfData([artist.id, told]),
    files: { ...files },
    tools,
  }
}

/** A picture that is there already: the film's own, or something its player makes of plain data. */
async function givenLayer({ source: { player, files, data } }: DrawnLayer, parts: LockedParts): Promise<MadeLayer> {
  return {
    // Which file plays which part, so that two cannot change places unseen.
    plan: hashOfData([player, Object.entries(files).map(([name, file]) => [name, nameOf(file, parts.root)]), data]),
    look: null,
    files: await hashesOf(Object.values(files), parts),
    tools: {},
  }
}

function maskOf({ mask }: DrawnLayer): string[] {
  return mask && 'picture' in mask ? [mask.picture] : []
}

/** Everything about a shot but its pictures. A mask's picture is named, not told where it is. */
function arrangementOf({ layers, ...shot }: FilmShot, { root }: LockedParts): unknown {
  const placed = layers.map(({ name, area, mask, opacity, source: { player } }) => {
    const shown = mask && 'picture' in mask ? { picture: nameOf(mask.picture, root) } : mask
    return { name, area, opacity, player, mask: shown }
  })
  return { ...shot, layers: placed }
}

async function hashesOf(files: readonly string[], { root }: Pick<LockedParts, 'root'>): Promise<Hashes> {
  const hashed = files.map(async (file) => [nameOf(file, root), hashOfBytes(await readFile(file))] as const)
  return Object.fromEntries(await Promise.all(hashed))
}

function nameOf(file: string, root: string): string {
  const name = relative(root, file)
  return name.startsWith('..') || isAbsolute(name) ? file : name
}

/**
 * For each resource, its definition and whatever of its folder the film is made from. That is each resource it names,
 * and any other whose files the code of one of those uses.
 */
async function resourcesIn(parts: LockedParts, files: Hashes): Promise<FilmState['resources']> {
  const { catalogue, owners, packages, root } = parts
  const folders = new Map(catalogue.all.map(({ id, folder }) => [id, folder]))
  for (const owner of owners) {
    const shelf = join(owner.folder, RESOURCES)
    const within = `${nameOf(shelf, root)}/`
    for (const name of Object.keys(files).filter((file) => file.startsWith(within))) {
      const [resource = ''] = name.slice(within.length).split('/')
      folders.set(`${owner.name}/${resource}`, join(shelf, resource))
    }
  }
  const found = [...folders].map(async ([id, folder]) => {
    const [owner = ''] = id.split('/')
    const version = packages.find(({ name }) => name === owner || name === `pack-${owner}`)?.version ?? null
    const within = `${nameOf(folder, root)}/`
    const own = Object.entries(files).filter(([name]) => name.startsWith(within))
    // One that the film does not name may have none, as long as nothing uses it.
    const definition = await hashesOf([join(folder, DEFINITION)], parts).catch(() => ({}))
    return [id, { version, sha256: hashOfData({ ...Object.fromEntries(own), ...definition }) }] as const
  })
  return Object.fromEntries(await Promise.all(found))
}

function cannotSay(id: string): string {
  return `${id} cannot say what it makes pictures from, so a film made with it cannot be locked`
}
