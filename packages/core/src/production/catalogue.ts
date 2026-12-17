import { z } from 'zod'

const DriverSchema = z.strictObject({
  summary: z.string(),
  positions: z.record(z.string(), z.number()),
  start: z.string(),
  seconds: z.number().positive(),
  ease: z.enum(['settle', 'cruise', 'snap']),
  declare: z.string(),
})

const ResourceSchema = z.strictObject({
  id: z.string(),
  kind: z.string(),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  status: z.enum(['provisional', 'approved']),
  summary: z.string().min(1),
  tags: z.array(z.string()).min(1),
  module: z.string(),
  anchors: z.record(z.string(), z.string()),
  drivers: z.record(z.string(), DriverSchema),
  options: z.record(z.string(), z.array(z.string()).min(1)),
  reveals: z.record(z.string(), z.record(z.string(), z.tuple([z.string(), z.string()]))),
  slots: z.record(z.string(), z.string()),
  data: z.array(z.string()),
  sources: z.array(z.string()),
})

export const CatalogueSchema = z.strictObject({
  /** Fingerprint of the Python this was read from, so a stale catalogue is noticed. */
  sourceHash: z.string(),
  roles: z.array(z.string()),
  resources: z.array(ResourceSchema),
})
export type Resource = z.infer<typeof ResourceSchema>
export type Driver = z.infer<typeof DriverSchema>

/** Every reusable resource and what it promises. */
export class Catalogue {
  private readonly byId: ReadonlyMap<string, Resource>

  constructor(data: z.infer<typeof CatalogueSchema>) {
    this.byId = new Map(data.resources.map((resource) => [resource.id, resource]))
  }

  find(id: string): Resource | undefined {
    return this.byId.get(id)
  }

  /** Every term must appear somewhere in a resource's id, summary, tags or names. */
  search(terms: readonly string[]): Resource[] {
    return [...this.byId.values()].filter((resource) => {
      const { id, summary, tags, anchors, drivers } = resource
      const text = [id, summary, ...tags, ...Object.keys(anchors), ...Object.keys(drivers)].join(' ').toLowerCase()
      return terms.every((term) => text.includes(term.toLowerCase()))
    })
  }

  /** The type that lets an editor and `tsc` catch a misspelled name. */
  toTypeScript(): string {
    const union = (names: readonly string[]) => names.map((name) => `'${name}'`).join(' | ') || 'never'
    const fields = (entries: readonly (readonly [string, readonly string[]])[]) =>
      entries.length === 0 ? '{}' : `{ ${entries.map(([name, values]) => `'${name}': ${union(values)}`).join('; ')} }`
    const rows = [...this.byId.values()].map(
      ({ id, anchors, drivers, options }) => `  '${id}': {
    anchors: ${union(Object.keys(anchors))}
    drivers: ${fields(Object.entries(drivers).map(([name, { positions }]) => [name, Object.keys(positions)]))}
    options: ${fields(Object.entries(options))}
  }`,
    )
    return `// Written by \`wf resources --refresh\`. Do not edit.\nexport type LibraryNames = {\n${rows.join('\n')}\n}\n`
  }
}
