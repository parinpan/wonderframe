import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Catalogue, isAbout, madeOf, type Resource, type ResourceOwner, ResourceSchema } from '@wonderframe/core'
import { readData } from './data-file'
import { exists } from './exists'

/** In each owner's folder. */
export const RESOURCES = 'resources'
export const DEFINITION = 'resource.json'

/**
 * The resources one film may use: its own, its profile's, and those of the packs of both. Each is found by its name
 * alone, so using one costs the same however many there are.
 */
export class ResourceLibrary {
  constructor(private readonly owners: readonly ResourceOwner[]) {}

  /** These resources, and everything they are made of. What nobody has is named, all of it at once. */
  async load(ids: readonly string[]): Promise<{ readonly catalogue: Catalogue; readonly missing: readonly string[] }> {
    const found = new Map<string, Resource>()
    const tried = new Set<string>()
    const missing: string[] = []
    const waiting = [...ids]
    for (let id = waiting.pop(); id !== undefined; id = waiting.pop()) {
      if (tried.has(id)) continue
      tried.add(id)
      try {
        const resource = await this.read(id)
        found.set(id, resource)
        waiting.push(...madeOf(resource))
      } catch (error) {
        missing.push(messageOf(error))
      }
    }
    return { catalogue: new Catalogue([...found.values()]), missing }
  }

  /** What everything is called. Reads no definition. */
  async ids(): Promise<string[]> {
    const named = this.owners.map(async (owner) => (await namesIn(owner)).map((name) => `${owner.name}/${name}`))
    return (await Promise.all(named)).flat().sort()
  }

  /** One that cannot be read is named, and hides no other. */
  async search(terms: readonly string[]): Promise<{ readonly found: Resource[]; readonly wrong: string[] }> {
    const read = await Promise.allSettled((await this.ids()).map((id) => this.read(id)))
    return {
      found: read.flatMap((each) => (each.status === 'fulfilled' && isAbout(each.value, terms) ? [each.value] : [])),
      wrong: read.flatMap((each) => (each.status === 'rejected' ? [messageOf(each.reason)] : [])),
    }
  }

  private async read(id: string): Promise<Resource> {
    const [ownerName = '', name = ''] = id.split('/')
    const owner = this.owners.find((each) => each.name === ownerName)
    if (!owner) {
      const known = this.owners.map((each) => each.name).join(', ')
      throw new Error(`"${id}" belongs to "${ownerName}", which this film does not use; it uses ${known}`)
    }
    const folder = join(owner.folder, RESOURCES, name)
    const file = join(folder, DEFINITION)
    if (!(await exists(file))) {
      throw new Error(`${ownerName} has no "${name}"; it has ${(await namesIn(owner)).join(', ') || 'nothing'}`)
    }
    return { id, folder, definition: await readData(file, ResourceSchema) }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function namesIn({ folder }: ResourceOwner): Promise<string[]> {
  const entries = await readdir(join(folder, RESOURCES), { withFileTypes: true }).catch(() => [])
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(({ name }) => name)
    .sort()
}
