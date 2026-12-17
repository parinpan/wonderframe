import {
  type Catalogue,
  type Control,
  lookUp,
  NameSchema,
  type Report,
  type Resource,
  splitTarget,
} from '@wonderframe/core'
import { z } from 'zod'
import type { ResolvedPart } from './plan'

export const PartSchema = z.strictObject({
  id: z.string().meta({ id: 'ResourceId' }),
  options: z.record(z.string(), z.string()).optional(),
})
type Part = z.infer<typeof PartSchema>

export const CastSchema = z.record(NameSchema, PartSchema)

/** The set and cast of one stage, looked up in the project's assets. Anything missing is reported. */
export class StageCast {
  constructor(
    /** What the film calls the stage. The set's parts go by this name. */
    private readonly stage: string,
    private readonly parts: { readonly set: Part; readonly cast: Readonly<Record<string, Part>> },
    private readonly catalogue: Catalogue,
    private readonly report: Report,
  ) {}

  get members(): string[] {
    return Object.keys(this.parts.cast)
  }

  /** What the room is lit for: the whole of the first cast member. */
  get lead(): string {
    const [first = this.stage] = this.members
    return `${first}.whole`
  }

  get controls(): Control[] {
    return this.members.flatMap((alias) =>
      Object.entries(this.resource(alias)?.drivers ?? {}).map(([name, driver]) => ({
        target: `${alias}.${name}`,
        driver,
      })),
    )
  }

  get anchors(): string[] {
    return [this.stage, ...this.members].flatMap((alias) =>
      Object.keys(this.resource(alias)?.anchors ?? {}).map((name) => `${alias}.${name}`),
    )
  }

  resolveSet(): ResolvedPart {
    return this.resolve(this.stage, this.parts.set)
  }

  resolveMembers(): Record<string, ResolvedPart> {
    return Object.fromEntries(
      Object.entries(this.parts.cast).map(([alias, part]) => [alias, this.resolve(alias, part)]),
    )
  }

  requireAnchor(target: string): void {
    const [alias, anchor] = splitTarget(target)
    if (!lookUp(this.resource(alias)?.anchors ?? {}, anchor)) this.report(`"${target}" is not an anchor`)
  }

  /** The control that reveals an anchor, and the position to run it to. */
  wayToReveal(target: string, style: string): { readonly target: string; readonly to: string } | undefined {
    const [alias, anchor] = splitTarget(target)
    const way = lookUp(lookUp(this.resource(alias)?.reveals ?? {}, anchor) ?? {}, style)
    if (way) return { target: `${alias}.${way[0]}`, to: way[1] }
    this.report(`"${target}" cannot be revealed as "${style}"`)
    return undefined
  }

  private resource(alias: string): Resource | undefined {
    const part = alias === this.stage ? this.parts.set : lookUp(this.parts.cast, alias)
    return part && this.catalogue.find(part.id)
  }

  private resolve(alias: string, { id, options = {} }: Part): ResolvedPart {
    const resource = this.catalogue.find(id)
    if (!resource) {
      this.report(`there is no "${id}" in this project's assets`)
      return { id, version: '0.0.0', module: '', options }
    }
    for (const [name, value] of Object.entries(options)) {
      if (!lookUp(resource.options, name)?.includes(value)) this.report(`"${alias}" has no option ${name}=${value}`)
    }
    const defaults = Object.fromEntries(
      Object.entries(resource.options).map(([name, values]) => [name, values[0] ?? '']),
    )
    return { id, version: resource.version, module: resource.module, options: { ...defaults, ...options } }
  }
}
