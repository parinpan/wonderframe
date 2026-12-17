import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  AdditionsSchema,
  type AssetPack,
  adjusted,
  type Compositor,
  type Format,
  FormatSchema,
  type Narrator,
  type Override,
  type Profile,
  ProfileSchema,
  type Project,
  type Renderer,
  type Review,
} from '@wonderframe/core'
import { z } from 'zod'
import { readData } from './data-file'
import { exists } from './exists'
import { InstalledLibrary, type Shelf } from './installed-library'
import type { ProjectFolder } from './project-folder'
import type { Workspace } from './workspace'

type Kind = 'renderer' | 'compositor' | 'narrator' | 'review'

/** The part of a package's manifest that says which file to load. */
const ManifestSchema = z.looseObject({
  exports: z.union([z.string(), z.looseObject({ '.': z.string() }).transform((paths) => paths['.'])]),
})

const AddingSchema = z.looseObject({ wonderframe: AdditionsSchema.optional() })

/**
 * What a project may choose, found by name: `blender` as a renderer is `extensions/renderer-blender`, and what that
 * exports by default is the part. Only what a project names is looked up, so it costs the same however much there is.
 */
export class Installed {
  constructor(private readonly where: Workspace) {}

  /** Looks up every choice. Another profile may be tried without touching the project. */
  async open(folder: ProjectFolder, triedProfile?: string): Promise<Project> {
    const choices = await folder.choices()
    const { id, language, narrator, reviews, packs, adds = {}, overrides = [] } = choices
    const profileName = triedProfile ?? choices.profile
    const profileFolder = await found(this.where.profiles, '', profileName, 'profile')
    const shelves = [
      await shelfIn(join(this.where.engine, 'standard'), null),
      await shelfIn(profileFolder, profileName),
      ...(await Promise.all(packs.map((name) => this.pack(name)))),
      { owner: id, folder: folder.path, adds },
    ]
    const library = await InstalledLibrary.open(shelves, choices.compositor)
    return {
      id,
      language,
      profile: await profileIn(profileFolder, profileName, overrides),
      profileFolder,
      format: await this.format(choices.format),
      renderers: await Promise.all(
        choices.renderers.map(async (name) => ({ name, part: await this.part<Renderer>('renderer', name) })),
      ),
      compositor: await this.part<Compositor>('compositor', choices.compositor),
      narrator: narrator === null ? null : await this.part<Narrator>('narrator', narrator),
      assets: await ownAssets(folder),
      reviews: await Promise.all(reviews.map((name) => this.part<Review>('review', name))),
      library,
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

  private async pack(name: string): Promise<Shelf> {
    return shelfIn(await found(this.where.extensions, 'pack-', name, 'pack'), name)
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

/** What a package says it adds, without running any of it. */
async function shelfIn(folder: string, owner: string | null): Promise<Shelf> {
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

/** The film's own models and sets, where it has any. */
async function ownAssets({ id, path: projectPath }: ProjectFolder): Promise<AssetPack[]> {
  const path = join(projectPath, 'assets')
  return (await exists(path)) ? [{ id: `${id.replaceAll('-', '_')}_assets`, path }] : []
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
