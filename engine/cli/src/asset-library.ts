import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { type AssetPack, Catalogue, type RenderSession, type Resource, ResourceSchema } from '@wonderframe/core'
import { z } from 'zod'

const PublishedSchema = z.strictObject({
  /** Fingerprint of the sources this was read from, so a stale catalogue is noticed. */
  sourceHash: z.string(),
  resources: z.array(ResourceSchema),
})

const NOT_SOURCE = '__pycache__'

/** The published contents of a project's asset packs. It refuses to be read once the sources have moved on. */
export class AssetLibrary {
  constructor(private readonly packs: readonly AssetPack[]) {}

  async read(): Promise<Catalogue> {
    return new Catalogue((await Promise.all(this.packs.map(readPack))).flat())
  }

  /** Asks the renderer what each pack promises, and writes it down with matching types. */
  async refresh(renderer: Pick<RenderSession, 'describe'>): Promise<void> {
    for (const pack of this.packs) {
      const resources = await renderer.describe(pack)
      const published = { sourceHash: await fingerprint(pack), resources }
      await writeFile(catalogueOf(pack), `${JSON.stringify(published, null, 2)}\n`)
      await writeFile(join(pack.path, 'names.generated.ts'), new Catalogue(resources).toTypeScript())
    }
  }
}

async function readPack(pack: AssetPack): Promise<Resource[]> {
  const text = await readFile(catalogueOf(pack), 'utf8').catch(() => undefined)
  const published = text === undefined ? undefined : PublishedSchema.safeParse(JSON.parse(text)).data
  if (published?.sourceHash !== (await fingerprint(pack))) {
    throw new Error(
      `"${pack.id}" changed since it was last described; run \`npm run wf resources <project> -- --refresh\``,
    )
  }
  return published.resources
}

function catalogueOf({ path }: AssetPack): string {
  return join(path, 'catalogue.json')
}

/** Covers every file in a subfolder. What sits at the top of a pack describes it, and is not part of it. */
async function fingerprint({ path }: AssetPack): Promise<string> {
  const entries = await readdir(path, { recursive: true, withFileTypes: true })
  const files = entries
    .filter((entry) => entry.isFile() && entry.parentPath !== path)
    .map(({ parentPath, name }) => join(parentPath, name).slice(path.length + 1))
    .filter((name) => !name.split(sep).some((part) => part === NOT_SOURCE || part.startsWith('.')))
    .sort()
  const hash = createHash('sha256')
  for (const name of files) hash.update(name).update(await readFile(join(path, name)))
  return hash.digest('hex')
}
