import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  AdditionsSchema,
  adjusted,
  type Compositor,
  type Format,
  FormatSchema,
  type Narrator,
  type Override,
  type Profile,
  ProfileSchema,
  type Project,
  type ProjectChoices,
  type Renderer,
  type ResourceOwner,
  type Review,
  type UsedPackage,
} from '@wonderframe/core'
import { z } from 'zod'
import { readData } from './data-file'
import { exists } from './exists'
import { InstalledLibrary, type Shelf } from './installed-library'
import type { ProjectFolder } from './project-folder'
import type { Workspace } from './workspace'

type Kind = 'renderer' | 'compositor' | 'narrator' | 'review'

/** Who a package is. */
const IdentitySchema = z.looseObject({ version: z.string().default('none') })

/** The part of a package's manifest that says which file to load. */
const ManifestSchema = z.looseObject({
  exports: z.union([z.string(), z.looseObject({ '.': z.string() }).transform((paths) => paths['.'])]),
})

const AddingSchema = z.looseObject({
  wonderframe: AdditionsSchema.optional(),
  dependencies: z.record(z.string(), z.string()).optional(),
})

const PACK = /^@wonderframe\/pack-(.+)$/

/**
 * What a project may choose, found by name: `blender` as a renderer is `extensions/renderer-blender`, and what that
 * exports by default is the part. Only what a project names is looked up, so it costs the same however much there is.
 */
export class Installed {
  constructor(private readonly where: Workspace) {}

  /** Looks up every choice. Another profile may be tried without touching the project. */
  async open(folder: ProjectFolder, triedProfile?: string): Promise<Project> {
    const choices = await folder.choices()
    const { id, language, narrator, reviews, workflow, packs, adds = {}, overrides = [] } = choices
    if (workflow !== undefined) await found(this.where.extensions, 'workflow-', workflow, 'workflow')
    const profileName = triedProfile ?? choices.profile
    const profileFolder = await found(this.where.profiles, '', profileName, 'profile')
    const profile = await profileIn(profileFolder, profileName, overrides)
    const ofProfile = await this.packs(profile.packs ?? [], `${profileName}'s pack`)
    const ofFilm = await this.packs(packs, "the film's pack", ofProfile)
    const owners = [
      await shelfIn(profileFolder, profileName),
      ...ofFilm.map(({ shelf }) => shelf),
      { owner: id, folder: folder.path, adds },
    ]
    const shelves = [await shelfIn(join(this.where.engine, 'standard'), null), ...owners]
    const library = await InstalledLibrary.open(shelves, choices.compositor)
    return {
      id,
      language,
      profile,
      profileFolder,
      format: await this.format(choices.format),
      renderers: await Promise.all(
        choices.renderers.map(async (name) => ({ name, part: await this.part<Renderer>('renderer', name) })),
      ),
      compositor: await this.part<Compositor>('compositor', choices.compositor),
      narrator: narrator === null ? null : await this.part<Narrator>('narrator', narrator),
      owners: owners.map(({ owner, folder: its }): ResourceOwner => ({ name: owner, folder: its })),
      meanings: library.meanings,
      vocabulary: library.vocabulary,
      reviews: await Promise.all(reviews.map((name) => this.part<Review>('review', name))),
      library,
      packages: await this.identified([
        ...(await this.engines()),
        { folder: profileFolder, name: profileName, because: "the film's profile" },
        ...ofFilm.map(({ shelf, because }) => ({ folder: shelf.folder, name: `pack-${shelf.owner}`, because })),
        ...this.tools(choices),
      ]),
      players: library.players,
      notes: overrides
        .filter(({ profile }) => profile !== profileName)
        .map(
          ({ path, profile }) => `"${path}" is overridden only in ${profile}, so here it is as ${profileName} has it`,
        ),
    }
  }

  private async part<Part>(kind: Kind, name: string): Promise<Part> {
    const folder = await found(this.where.extensions, `${kind}-`, name, kind)
    const part = await defaultExportOf(folder)
    const does = kind === 'review' ? 'examine' : 'start'
    if (typeof part === 'object' && part !== null && does in part) return part as Part
    throw new Error(`${folder} must export by default an object that can "${does}", as every ${kind} does`)
  }

  /** These packs, and those they are built on, each once, after those that are here already. */
  private async packs(
    names: readonly string[],
    because: string,
    before: readonly UsedPack[] = [],
  ): Promise<UsedPack[]> {
    const packs = new Map(before.map((pack) => [pack.shelf.owner, pack]))
    const waiting = names.toReversed().map((name) => ({ name, because }))
    for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
      const { name } = next
      if (packs.has(name)) continue
      const folder = await found(this.where.extensions, 'pack-', name, 'pack')
      packs.set(name, { shelf: await shelfIn(folder, name), because: next.because })
      const { dependencies = {} } = await readData(join(folder, 'package.json'), AddingSchema)
      const under = Object.keys(dependencies).flatMap((dependency) => PACK.exec(dependency)?.[1] ?? [])
      waiting.push(...under.map((each) => ({ name: each, because: `pack-${name} is built on it` })))
    }
    return [...packs.values()]
  }

  /** The engine, in its own parts. */
  private async engines(): Promise<Unidentified[]> {
    const names = (await readdir(this.where.engine, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name)
    return names.sort().map((name) => ({ name, folder: join(this.where.engine, name), because: 'the engine' }))
  }

  /** Everything that the film chose for a job. */
  private tools({ format, renderers, compositor, narrator, reviews, workflow }: ProjectChoices): Unidentified[] {
    const chosen = [
      ...renderers.map((name) => ['renderer', name]),
      ['compositor', compositor],
      ...(narrator === null ? [] : [['narrator', narrator]]),
      ...reviews.map((name) => ['review', name]),
      ...(workflow === undefined ? [] : [['workflow', workflow]]),
      ['formats', format.split('/')[0]],
    ]
    return chosen.map(([kind, name]) => ({
      name: `${kind}-${name}`,
      folder: join(this.where.extensions, `${kind}-${name}`),
      because: `the film's ${kind === 'formats' ? 'format' : kind}`,
    }))
  }

  private identified(parts: readonly Unidentified[]): Promise<UsedPackage[]> {
    return Promise.all(
      parts.map(async (part) => ({
        ...part,
        version: (await readData(join(part.folder, 'package.json'), IdentitySchema)).version,
      })),
    )
  }

  /** `social/vertical` is `vertical.json` in `extensions/formats-social`. */
  private async format(id: string): Promise<Format> {
    const [pack = '', name = ''] = id.split('/')
    const folder = await found(this.where.extensions, 'formats-', pack, 'package of formats')
    const file = join(folder, `${name}.json`)
    if (!(await exists(file))) {
      const others = (await readdir(folder)).filter((each) => each.endsWith('.json') && each !== 'package.json')
      throw new Error(`there is no format called "${id}"; ${pack} has ${others.join(', ').replaceAll('.json', '')}`)
    }
    return { id, ...(await readData(file, FormatSchema.omit({ id: true }))) }
  }
}

/** Somebody's, so not the engine's. */
type OwnShelf = Shelf & { readonly owner: string }

type Unidentified = Omit<UsedPackage, 'version'>

interface UsedPack {
  readonly shelf: OwnShelf
  readonly because: string
}

/** What a package says it adds, without running any of it. */
async function shelfIn<Owner extends string | null>(folder: string, owner: Owner): Promise<Shelf & { owner: Owner }> {
  const { wonderframe: adds = {} } = await readData(join(folder, 'package.json'), AddingSchema)
  return { owner, folder, adds }
}

/** A profile, as a film adjusts it. It must be right by itself too. */
async function profileIn(folder: string, name: string, overrides: readonly Override[]): Promise<Profile> {
  const file = join(folder, 'profile.json')
  const { id } = await readData(file, ProfileSchema)
  if (id !== name) throw new Error(`profiles/${name} calls itself "${id}"`)
  const its = overrides.filter(({ profile }) => profile === name)
  const { data, error } = ProfileSchema.safeParse(adjusted(await readData(file, z.json()), its))
  if (data) return data
  throw new Error(`the overrides of ${name} make it wrong:\n${z.prettifyError(error)}`)
}

async function found(parent: string, prefix: string, name: string, what: string): Promise<string> {
  const folder = join(parent, `${prefix}${name}`)
  if (/^[a-z0-9-]+$/.test(name) && (await exists(join(folder, 'package.json')))) return folder
  const others = (await readdir(parent, { withFileTypes: true }))
    .filter((each) => each.isDirectory() && each.name.startsWith(prefix))
    .map((each) => each.name.slice(prefix.length))
  throw new Error(`there is no ${what} called "${name}"; there is ${others.sort().join(', ') || 'none at all'}`)
}

async function defaultExportOf(folder: string): Promise<unknown> {
  const { exports: entry } = await readData(join(folder, 'package.json'), ManifestSchema)
  const module: { default?: unknown } = await import(pathToFileURL(join(folder, entry)).href)
  if (module.default === undefined) throw new Error(`${folder} exports nothing by default, so it offers nothing`)
  return module.default
}
