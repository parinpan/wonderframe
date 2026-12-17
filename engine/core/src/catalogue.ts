import { z } from 'zod'
import { OwnedNameSchema } from './action'

const DriverSchema = z.strictObject({
  summary: z.string(),
  positions: z.record(z.string(), z.number()),
  start: z.string(),
  /** How long it usually takes, and the curve it usually moves along. Without them, every action must say. */
  seconds: z.number().positive().optional(),
  ease: OwnedNameSchema.optional(),
  /** Whether it can be told one thing at a time, or layers `add` to it or `multiply` it. */
  mix: z.enum(['exclusive', 'add', 'multiply']),
  declare: z.string(),
})

export const ResourceSchema = z.strictObject({
  id: z.string(),
  kind: z.string(),
  /** For sets: the kind of light it asks the profile for. */
  mood: z.string(),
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

export type Resource = z.infer<typeof ResourceSchema>
export type Driver = z.infer<typeof DriverSchema>

/** Every resource a project may use, and what each one promises. */
export class Catalogue {
  private readonly byId: ReadonlyMap<string, Resource>

  constructor(resources: readonly Resource[]) {
    const twice = resources.find(({ id }, index) => resources.findIndex((other) => other.id === id) !== index)
    if (twice) throw new Error(`two resources are called "${twice.id}"`)
    this.byId = new Map(resources.map((resource) => [resource.id, resource]))
  }

  get all(): readonly Resource[] {
    return [...this.byId.values()]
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
}
