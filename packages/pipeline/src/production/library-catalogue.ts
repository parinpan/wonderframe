import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Catalogue, CatalogueSchema } from '@wonderframe/core/production'

interface CatalogueWriter {
  writeCatalogue(out: string, sourceHash: string): Promise<void>
}

/** The library's published index. It refuses to be read once the Python it describes has moved on. */
export class LibraryCatalogue {
  private readonly file: string

  constructor(private readonly folder: string) {
    this.file = join(folder, 'catalogue.json')
  }

  async read(): Promise<Catalogue> {
    const published = CatalogueSchema.parse(JSON.parse(await readFile(this.file, 'utf8')))
    if (published.sourceHash !== (await this.fingerprint())) {
      throw new Error(
        'the library has changed since its catalogue was written; run `npm run wf resources -- --refresh`',
      )
    }
    return new Catalogue(published)
  }

  async refresh(renderer: CatalogueWriter): Promise<void> {
    await renderer.writeCatalogue(this.file, await this.fingerprint())
    await writeFile(join(this.folder, 'src/names.generated.ts'), (await this.read()).toTypeScript())
  }

  private async fingerprint(): Promise<string> {
    const sources = join(this.folder, 'blender')
    const names = (await readdir(sources, { recursive: true })).filter((name) => name.endsWith('.py')).sort()
    const hash = createHash('sha256')
    for (const name of names) hash.update(name).update(await readFile(join(sources, name)))
    return hash.digest('hex')
  }
}
