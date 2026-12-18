import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Installed, ProjectFolder, Studio, Workspace } from '@wonderframe/cli'
import type { Action, Additions, ProjectChoices } from '@wonderframe/core'
import type { BlenderRenderer } from '@wonderframe/renderer-blender'
import { packages, ROOT } from '../../repository'
import { IsolatedCopy } from './isolated-copy'
import { FUZZY_MODELS } from './toys'

const FUZZY = join(ROOT, 'test/proofs/parts/resources')
/** Soft light, grey things, nothing over the pictures, and standards that object to nothing. */
export const DAYLIGHT = join(ROOT, 'test/proofs/parts/profiles/daylight')
/** A second renderer, written for the proofs alone. */
export const FLAT = join(ROOT, 'test/proofs/parts/extensions/renderer-flat')

/** Text and bytes are written as they are, and anything else as JSON. */
export type Files = Readonly<Record<string, string | Uint8Array | object>>

export interface InventedFilm extends Pick<ProjectChoices, 'id' | 'profile' | 'format' | 'reviews'> {
  readonly seconds: number
  readonly packs?: string[]
  readonly renderer?: string
  /** Instead of a table with two balls, and how everything on it begins. */
  readonly stage?: { readonly layer: object; readonly begin: Readonly<Record<string, string>> }
  readonly framing?: string
  /** What happens besides the ball's one hop, when the word "up" is said. */
  readonly actions?: readonly Action[]
  /** Layers in front of the table and its balls. */
  readonly inFront?: readonly object[]
  /** Whether there is a table at all. Without one, nothing is drawn in three dimensions. */
  readonly isFlat?: boolean
}

function choicesOf(film: InventedFilm): ProjectChoices {
  const { id, profile, format, reviews, packs = [], renderer = 'blender' } = film
  const tools = { renderers: [renderer], compositor: 'remotion', narrator: null }
  return { summary: 'Invented', keywords: [], language: 'en', ...tools, id, profile, format, reviews, packs }
}

const HOP: Action = { verb: 'run', target: 'ball.hop', to: 'up', seconds: 0.3, curve: 'snap' }

function productionOf(film: InventedFilm): object {
  const { id, seconds, actions = [HOP], inFront = [], isFlat = false, stage = ballsOnTable(film) } = film
  const beats = [{ cue: 'up', actions }]
  const staged = isFlat ? { layers: inFront } : { layers: [stage.layer, ...inFront], begin: stage.begin }
  return { id, shots: [{ id: 'hop', ...staged, say: 'line', seconds, beats }] }
}

function ballsOnTable({ id, framing = 'wide' }: InventedFilm): NonNullable<InventedFilm['stage']> {
  const camera = { on: 'ball.whole', framing }
  const ball = { id: `${id}/ball` }
  const begin = Object.fromEntries(
    ['ball', 'other'].flatMap((name) => [
      [`${name}.spin`, 'home'],
      [`${name}.hop`, 'down'],
    ]),
  )
  const shown = { light: 'interior', lightFor: 'ball.whole', guide: 'lamp', creep: 'slow' }
  return {
    begin,
    layer: { kind: 'stage', set: { id: `${id}/table` }, cast: { ball, other: ball }, camera, ...shown },
  }
}

/** Invented films in a workspace of their own, made with the repository's real extensions and profiles. */
export class InventedWorkspace {
  private constructor(
    private readonly copy: IsolatedCopy,
    readonly where: Workspace,
  ) {}

  static async of(films: readonly InventedFilm[]): Promise<InventedWorkspace> {
    const shared = (await packages()).filter(({ layer }) => layer !== 'projects')
    const copy = await IsolatedCopy.of(shared.map(({ layer, folder }) => `${layer}/${folder}`))
    const workspace = new InventedWorkspace(copy, new Workspace(copy.path))
    for (const film of films) await workspace.add(film)
    return workspace
  }

  /** Adds a whole film from a folder, as someone would put one in `projects/`. */
  async plantFilm(folder: string): Promise<void> {
    await cp(folder, join(this.where.projects, basename(folder)), { recursive: true })
  }

  /** Adds a review that only this workspace has. `source` is its whole module. */
  async plantReview(name: string, source: string): Promise<void> {
    const path = join(this.where.extensions, `review-${name}`)
    await mkdir(path)
    await writeFile(join(path, 'package.json'), JSON.stringify({ type: 'module', exports: './index.ts' }))
    await writeFile(join(path, 'index.ts'), source)
  }

  /** Adds a pack that only this workspace has, from its whole files. */
  async plantPack(name: string, adds: Additions, files: Files): Promise<void> {
    const manifest = { 'package.json': { type: 'module', wonderframe: adds } }
    await write(join(this.where.extensions, `pack-${name}`), { ...manifest, ...files })
  }

  /** Adds a whole extension from a folder, as someone would put one in `extensions/`. */
  async plantExtension(folder: string): Promise<void> {
    await cp(folder, join(this.where.extensions, basename(folder)), { recursive: true })
  }

  /** Adds files to a folder, by its path from the root. */
  plant(folder: string, files: Files): Promise<void> {
    return write(join(this.where.root, folder), files)
  }

  /** Changes one JSON file, by its path from the root. */
  async rewrite(file: string, change: (data: never) => object): Promise<void> {
    const path = join(this.where.root, file)
    await writeFile(path, JSON.stringify(change(JSON.parse(await readFile(path, 'utf8')) as never)))
  }

  /** Adds a whole profile from a folder, as someone would put one in `profiles/`. */
  async plantProfile(folder: string): Promise<void> {
    await cp(folder, join(this.where.profiles, basename(folder)), { recursive: true })
  }

  /** Opens a film as `wf` would, whether a project or one that a profile keeps, called `<profile>/<film>`. */
  async studio(id: string): Promise<Studio> {
    const { folder: shelf, name } = this.where.shelfOf(id)
    const folder = new ProjectFolder(name, shelf, id)
    const places = { root: this.where.root, cacheFolder: this.where.cacheOf(id), outputFolder: this.where.outputOf(id) }
    return new Studio(folder, await new Installed(this.where).open(folder), places)
  }

  remove(): Promise<void> {
    return this.copy.remove()
  }

  private async add(film: InventedFilm): Promise<void> {
    const path = join(this.where.projects, film.id)
    await cp(FUZZY, join(path, 'resources'), { recursive: true })
    await write(path, {
      'project.json': choicesOf(film),
      'production.json': productionOf(film),
      'words/en.json': { line: `The ${film.id} goes {up}up.` },
      ...FUZZY_MODELS,
    })
  }
}

async function write(folder: string, files: Files): Promise<void> {
  for (const [name, content] of Object.entries(files)) {
    const file = join(folder, name)
    await mkdir(dirname(file), { recursive: true })
    const isRaw = typeof content === 'string' || content instanceof Uint8Array
    await writeFile(file, isRaw ? content : JSON.stringify(content))
  }
}

/**
 * Everything that decides a film's pictures, as text: its settings, its plans, its keys, what its reviews say and what
 * a lock would hold it to, or why it would not.
 */
export async function openFilm(root: string, id: string): Promise<string> {
  const { project, cut, keys, said, studio } = await inspected(root, id)
  const lock = await studio.madeFrom().catch(({ message }: Error) => message)
  return JSON.stringify({ project, cut, keys: Object.values(keys), said, lock })
}

/** For each shot of a film, the key that its final pictures are kept by. Only what can change them changes it. */
export async function keysOf(root: string, id: string): Promise<Readonly<Record<string, string>>> {
  return (await inspected(root, id)).keys
}

async function inspected(root: string, id: string) {
  const where = new Workspace(root)
  const folder = new ProjectFolder(id, where.projects)
  const project = await new Installed(where).open(folder)
  const places = { root, cacheFolder: where.cacheOf(id), outputFolder: where.outputOf(id) }
  const context = { ...places, profile: project.profile, profileFolder: project.profileFolder, owners: project.owners }
  // The contract has no keys, but this renderer does, and they cover everything that can change a picture.
  const renderer = project.renderers[0]?.part.start(context) as BlenderRenderer

  const studio = new Studio(folder, project, places)
  const cut = await studio.compile()
  const catalogue = await studio.catalogueOf(cut)
  const keys = await Promise.all(
    (await studio.everythingDrawn()).map(async ({ shot, drawing }) => {
      return [shot.id, (await renderer.identify('plates', drawing, 'final')).key] as const
    }),
  )
  const subject = { cut, catalogue, projectPath: folder.path }
  const said = (await Promise.all(project.reviews.map((review) => review.examine(subject)))).flat()
  return { project, cut, keys: Object.fromEntries(keys), said, studio }
}
