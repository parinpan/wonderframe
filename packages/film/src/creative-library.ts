import { z } from 'zod'

export const ResourceSchema = z.strictObject({
  id: z.string().regex(/^[a-z]+\.[a-z][a-z0-9-]*$/),
  kind: z.enum(['material', 'lighting', 'lens', 'prop', 'body', 'character', 'set', 'performance', 'choreography']),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  status: z.enum(['provisional', 'approved']),
  summary: z.string().min(1),
  tags: z.array(z.string()),
  /** Python module and function. */
  source: z.string(),
  /** Configurable options and their defaults, as written in Python. */
  options: z.record(z.string(), z.string()),
})

export type CreativeResource = z.infer<typeof ResourceSchema>

/** The studio's reusable work. Search it before making anything. */
export class CreativeLibrary {
  constructor(readonly resources: readonly CreativeResource[]) {}

  static parse(json: unknown): CreativeLibrary {
    return new CreativeLibrary(z.array(ResourceSchema).parse(json))
  }

  /** Resources matching any search term, best matches first. No terms lists everything. */
  search(terms: readonly string[]): CreativeResource[] {
    if (terms.length === 0) return [...this.resources]
    return this.resources
      .map((resource) => ({ resource, score: score(resource, terms) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ resource }) => resource)
  }
}

const WEIGHT = { id: 3, tag: 2, summary: 1 } as const

function score({ id, kind, tags, summary }: CreativeResource, terms: readonly string[]): number {
  return terms.reduce((sum, raw) => {
    const term = raw.toLowerCase()
    const named = id.includes(term) || kind === term ? WEIGHT.id : 0
    const tagged = tags.includes(term) ? WEIGHT.tag : 0
    const described = summary.toLowerCase().includes(term) ? WEIGHT.summary : 0
    return sum + named + tagged + described
  }, 0)
}
