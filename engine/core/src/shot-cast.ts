import { CAMERA } from './camera-controls'
import type { Catalogue, Resource } from './catalogue'
import type { Control } from './control-tracks'
import type { Report } from './moment-track'
import { lookUp } from './names'
import type { Shot } from './production'
import type { ResolvedPart } from './scene-plan'

const SET = 'set'

/** The set and cast of one shot, looked up in the project's assets. Anything missing is reported. */
export class ShotCast {
  constructor(
    private readonly shot: Shot,
    private readonly catalogue: Catalogue,
    private readonly report: Report,
  ) {
    for (const taken of [SET, CAMERA]) {
      if (taken in shot.cast) report(`nobody in the cast may be called "${taken}"`)
    }
  }

  /** The anchor the room is lit for: the whole of the first cast member. */
  get lead(): string {
    const [first = SET] = Object.keys(this.shot.cast)
    return `${first}.whole`
  }

  get controls(): Control[] {
    return Object.keys(this.shot.cast).flatMap((alias) =>
      Object.entries(this.resource(alias)?.drivers ?? {}).map(([name, driver]) => ({
        target: `${alias}.${name}`,
        driver,
      })),
    )
  }

  resolveSet(): ResolvedPart {
    return this.resolve(SET, this.shot.set)
  }

  resolveMembers(): Record<string, ResolvedPart> {
    return Object.fromEntries(Object.entries(this.shot.cast).map(([alias, part]) => [alias, this.resolve(alias, part)]))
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
    const part = alias === SET ? this.shot.set : lookUp(this.shot.cast, alias)
    return part && this.catalogue.find(part.id)
  }

  private resolve(alias: string, { id, options = {} }: Shot['set']): ResolvedPart {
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

export function splitTarget(target: string): [alias: string, name: string] {
  const [alias = '', name = ''] = target.split('.')
  return [alias, name]
}
