import { cp, mkdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { AssetLibrary, Installed, ProjectFolder, Studio, Workspace } from '@wonderframe/cli'
import type { Action, Additions, Profile, ProjectChoices } from '@wonderframe/core'
import type { BlenderRenderer } from '@wonderframe/renderer-blender'
import { stagesIn } from '@wonderframe/standard'
import { packages, ROOT } from '../../repository'
import { IsolatedCopy } from './isolated-copy'

const FUZZY = join(ROOT, 'test/proofs/parts/blender/fuzzy')
const DAYLIGHT = join(ROOT, 'test/proofs/parts/blender/daylight')
const BARE_SKIN = join(ROOT, 'test/proofs/parts/remotion/bare.tsx')
const LENIENT: Profile['standards'] = {
  longestStillSeconds: 60,
  mostHidden: 1,
  mostOutside: 1,
  smallestSubjectPx: 1,
  smallestGapPx: 0,
  mostCovering: 1,
}

export interface InventedFilm extends Pick<ProjectChoices, 'id' | 'profile' | 'format' | 'reviews'> {
  readonly seconds: number
  readonly packs?: string[]
  readonly framing?: string
  /** What happens besides the ball's one hop, when the word "up" is said. */
  readonly actions?: readonly Action[]
  /** Layers in front of the table and its balls. */
  readonly inFront?: readonly object[]
  /** Whether there is a table at all. Without one, nothing is drawn in three dimensions. */
  readonly isFlat?: boolean
}

function choicesOf(film: InventedFilm): ProjectChoices {
  const { id, profile, format, reviews, packs = [] } = film
  const tools = { renderers: ['blender'], compositor: 'remotion', narrator: null }
  return { summary: 'Invented', keywords: [], language: 'en', ...tools, id, profile, format, reviews, packs }
}

const HOP: Action = { verb: 'run', target: 'ball.hop', to: 'up' }

function productionOf(film: InventedFilm): object {
  const { id, seconds, actions = [HOP], framing = 'wide', inFront = [], isFlat = false } = film
  const beats = [{ cue: 'up', actions }]
  const camera = { on: 'ball.whole', framing }
  const cast = { ball: { id: 'thing.ball' }, other: { id: 'thing.ball' } }
  const stage = { kind: 'stage', set: { id: 'set.table' }, cast, camera }
  return { id, shots: [{ id: 'hop', layers: isFlat ? inFront : [stage, ...inFront], say: 'line', seconds, beats }] }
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
  async plantPack(name: string, adds: Additions, files: Readonly<Record<string, string>>): Promise<void> {
    const path = join(this.where.extensions, `pack-${name}`)
    await mkdir(path)
    await writeFile(join(path, 'package.json'), JSON.stringify({ type: 'module', wonderframe: adds }))
    for (const [file, text] of Object.entries(files)) await writeFile(join(path, file), text)
  }

  /** Adds the profile `daylight`: soft light, grey things, nothing over the pictures, and standards that object to nothing. */
  async plantDaylight(): Promise<void> {
    const [borrowed] = (await packages()).filter(({ layer }) => layer === 'profiles')
    const { default: profile } = (await import(borrowed?.name ?? '')) as { default: Profile }
    const path = join(this.where.profiles, 'daylight')
    await cp(DAYLIGHT, join(path, 'blender/daylight'), { recursive: true })
    await cp(BARE_SKIN, join(path, 'skin.tsx'))
    const looks = {
      'renderer-blender': { path: join(path, 'blender'), package: 'daylight' },
      'compositor-remotion': { skin: join(path, 'skin.tsx') },
    }
    const daylight: Profile = { ...profile, id: 'daylight', looks, framings: ['near', 'far'], standards: LENIENT }
    await writeFile(join(path, 'package.json'), JSON.stringify({ type: 'module', exports: './index.ts' }))
    await writeFile(join(path, 'index.ts'), `export default ${JSON.stringify(daylight)}`)
  }

  /** Opens a film as `wf` would. */
  async studio(id: string): Promise<Studio> {
    const folder = new ProjectFolder(id, this.where.projects)
    const places = { root: this.where.root, cacheFolder: this.where.cacheOf(id), outputFolder: this.where.outputOf(id) }
    return new Studio(folder, await new Installed(this.where).open(folder), places)
  }

  remove(): Promise<void> {
    return this.copy.remove()
  }

  private async add(film: InventedFilm): Promise<void> {
    const path = join(this.where.projects, film.id)
    await mkdir(join(path, 'words'), { recursive: true })
    await cp(FUZZY, join(path, `assets/blender/${film.id}_assets`), { recursive: true })
    const files = {
      'project.json': choicesOf(film),
      'production.json': productionOf(film),
      'words/en.json': { line: `The ${film.id} goes {up}up.` },
    }
    for (const [name, data] of Object.entries(files)) await writeFile(join(path, name), JSON.stringify(data))
  }
}

/** Everything that decides a film's pictures, as text: its settings, its plans, its keys and what its reviews say. */
export async function openFilm(root: string, id: string): Promise<string> {
  const where = new Workspace(root)
  const folder = new ProjectFolder(id, where.projects)
  const project = await new Installed(where).open(folder)
  const places = { root, cacheFolder: where.cacheOf(id), outputFolder: where.outputOf(id) }
  const context = { ...places, profile: project.profile, assets: project.assets }
  // The contract has no keys, but this renderer does, and they cover everything that can change a picture.
  const renderer = project.renderers[0]?.part.start(context) as BlenderRenderer

  const library = new AssetLibrary(project.assets)
  await library.refresh([renderer])
  const catalogue = await library.read()
  const cut = await new Studio(folder, project, places).compile()
  const keys = await Promise.all(
    cut.shots
      .flatMap(stagesIn)
      .map(async (stage) => (await renderer.identify('plates', stage, catalogue, 'final')).key),
  )
  const subject = { cut, catalogue, projectPath: folder.path }
  const said = (await Promise.all(project.reviews.map((review) => review.examine(subject)))).flat()
  return JSON.stringify({ project, cut, keys, said })
}
