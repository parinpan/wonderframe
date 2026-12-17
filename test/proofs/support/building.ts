import { basename, join } from 'node:path'
import { ResourceLibrary } from '@wonderframe/cli'
import { isDressed, type Level, ProfileSchema, partOf, type ResourceUse, type Shaped } from '@wonderframe/core'
import { BlenderLook, BlenderLookSchema, BlenderRenderer } from '@wonderframe/renderer-blender'
import { BLENDER } from './furry-shot'

const ANYWHERE: Level = { height: 0, width: 1, depth: 1, within: 1, share: 0 }
const MATT = { recipe: 'matt', tone: 0.5 }

/** Where to find everything that building one owner's resources needs. All of it is inside `root`. */
export interface Workplace {
  readonly root: string
  /** The folder of the profile whose look they wear. */
  readonly look: string
  /** Surfaces that this look lacks are grey, because a pack may ask for some that only other looks have. */
  readonly isForgiving: boolean
}

/**
 * Builds everything that an owner has, in Blender, once for each value of each option, and holds each to its
 * definition. Returns what was wrong, by id, and how many were built.
 */
export async function buildAll(owner: { name: string; folder: string }, others: readonly string[], at: Workplace) {
  const owners = [owner, ...others.map((folder) => ({ name: nameOf(folder), folder: join(at.root, folder) }))]
  const library = new ResourceLibrary(owners)
  const ids = (await library.ids()).filter((id) => id.startsWith(`${owner.name}/`))
  const { catalogue, missing } = await library.load(ids)
  const wrong = [...missing]
  let built = 0
  for (const resource of catalogue.all.filter(({ id }) => ids.includes(id))) {
    if (isDressed(resource)) continue
    const definition = resource.definition as Shaped
    const renderer = new BlenderRenderer({
      blenderPath: BLENDER,
      root: at.root,
      enginePath: join(at.root, 'extensions/renderer-blender/blender'),
      sourcePath: join(at.root, 'extensions/renderer-blender/src'),
      owners,
      look: await lookOf(at, Object.keys(definition.surfaces)),
      cacheFolder: join(at.root, '.wonderframe/building'),
    })
    const unused = {
      surfaces: new Set(Object.keys(definition.surfaces)),
      lamps: new Set(Object.keys(definition.lamps ?? {})),
    }
    let refused = 0
    for (const use of usesOf(resource.id, definition)) {
      const asset = { resource: { ...resource, definition }, form: 'blender' }
      await renderer.inspect(asset, use, ANYWHERE).then(
        ({ surfaces, lamps }) => {
          built += 1
          for (const role of surfaces) unused.surfaces.delete(role)
          for (const role of lamps) unused.lamps.delete(role)
        },
        (error: unknown) => {
          refused += 1
          wrong.push(`${resource.id}: ${String(error).split('\n')[0]}`)
        },
      )
    }
    for (const [kind, names] of Object.entries(unused)) {
      if (refused === 0 && names.size > 0) wrong.push(`${resource.id} never has the ${kind} ${[...names].join(', ')}`)
    }
  }
  return { built, wrong }
}

async function lookOf({ look, isForgiving }: Workplace, roles: readonly string[]): Promise<BlenderLook> {
  const { default: told } = await import(join(look, 'profile.json'), { with: { type: 'json' } })
  const profile = ProfileSchema.parse(told)
  const drawn = partOf(profile, 'renderer-blender', BlenderLookSchema)
  const spare = isForgiving ? Object.fromEntries(roles.map((role) => [role, MATT])) : {}
  return new BlenderLook(profile.id, { ...drawn, surfaces: { ...spare, ...drawn.surfaces } }, look)
}

/** The first value of each option, and then each other value of each by itself. */
function usesOf(id: string, { options = {}, surfaces }: Shaped): ResourceUse[] {
  const worn = Object.fromEntries(Object.keys(surfaces).map((role) => [role, role]))
  const first = Object.fromEntries(Object.entries(options).map(([name, { values }]) => [name, values[0] ?? '']))
  const others = Object.entries(options).flatMap(([name, { values }]) =>
    values.slice(1).map((value) => ({ ...first, [name]: value })),
  )
  return [first, ...others].map((chosen) => ({ id, options: chosen, surfaces: worn }))
}

function nameOf(folder: string): string {
  return basename(folder).replace(/^pack-/, '')
}
