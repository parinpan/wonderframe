import {
  Assembly,
  type Assume,
  type Catalogue,
  type Control,
  handedOn,
  lookUp,
  MarkSchema,
  MeaningIdSchema,
  NameSchema,
  ownerOf,
  type Piece,
  type Report,
  ResourceIdSchema,
  type ResourceUse,
  StandShape,
  standOn,
} from '@wonderframe/core'
import { z } from 'zod'
import type { ResolvedPart } from './plan'

const ChosenOptionsSchema = z.record(NameSchema, z.string())

/**
 * A thing, by its name or by what it means. By its name, `options` are its own. By what it means, they are kept apart
 * by the resource they are for, because another look answers with another one, which has options of its own.
 */
const chosen = {
  id: ResourceIdSchema.optional(),
  fits: MeaningIdSchema.optional(),
  options: z.union([ChosenOptionsSchema, z.record(ResourceIdSchema, ChosenOptionsSchema)]).optional(),
}
interface Choice {
  readonly id?: string | undefined
  readonly fits?: string | undefined
  readonly options?: object | undefined
}

function inChoice({ id, fits, options = {} }: Choice): string | undefined {
  if ((id === undefined) === (fits === undefined)) {
    return 'say either which thing it is ("id") or what it means ("fits")'
  }
  const areById = Object.values(options).every((value) => typeof value === 'object')
  if (fits === undefined || areById) return undefined
  return 'with "fits", put options under the id of the resource that they are for'
}

function refuseVagueness(choice: Choice, context: z.core.$RefinementCtx): void {
  const complaint = inChoice(choice)
  if (complaint) context.addIssue(complaint)
}

export const SetSchema = z.strictObject(chosen).superRefine(refuseVagueness)
const MemberSchema = z
  .strictObject({
    ...chosen,
    /** Another member's mark, or the set's, to stand on and move with. */
    on: MarkSchema.optional(),
    ...StandShape,
  })
  .superRefine(refuseVagueness)
type Member = z.infer<typeof MemberSchema>
type Chosen = Pick<Member, 'id' | 'fits' | 'options'>

export const CastSchema = z.record(NameSchema, MemberSchema)

/** Which resource a film means, and the options it chose for that one. */
function meant({ id, fits, options = {} }: Chosen, bound: (meaning: string) => string | undefined) {
  if (id !== undefined) return { id, options: options as Record<string, string> }
  const answer = fits === undefined ? undefined : bound(fits)
  if (answer === undefined) return undefined
  return { id: answer, options: lookUp(options as Record<string, Record<string, string>>, answer) ?? {} }
}

/**
 * Options for another resource of whoever answers. Those for other owners are for other looks, and nobody here can
 * tell whether they are right.
 */
function misspelt({ fits, options = {} }: Chosen, answer: string): string[] {
  if (fits === undefined) return []
  return Object.keys(options).filter((id) => id !== answer && ownerIn(id) === ownerIn(answer))
}
const ownerIn = (id: string) => id.split('/')[0]

/** The resources that a stage names. */
export function usedBy(
  { set, cast }: { readonly set: Chosen; readonly cast: Readonly<Record<string, Chosen>> },
  bound: (meaning: string) => string | undefined,
): string[] {
  return [set, ...Object.values(cast)].flatMap((each) => meant(each, bound)?.id ?? [])
}

/** One member, put together. */
interface Present {
  readonly assembly: Assembly
  readonly told: Member
  readonly options: Readonly<Record<string, string>>
}

export interface CastSetting {
  readonly catalogue: Catalogue
  /** What the film's profile answers a meaning with. */
  readonly bindings: Readonly<Record<string, string>>
  readonly report: Report
  readonly assume: Assume
}

/** The set and cast of one stage, with everything they are made of. Anything missing is reported. */
export class StageCast {
  private readonly present: ReadonlyMap<string, Present>

  constructor(
    /** What the film calls the stage. The set's parts go by this name. */
    private readonly stage: string,
    { set, cast }: { readonly set: Chosen; readonly cast: Readonly<Record<string, Member>> },
    private readonly setting: CastSetting,
  ) {
    const present = new Map<string, Present>()
    if (lookUp(cast, stage)) setting.report(`nobody in a cast may be called "${stage}", which is the stage itself`)
    for (const [alias, told] of Object.entries<Member>({ [stage]: set, ...cast })) {
      const found = this.bring(alias, told)
      if (found) present.set(alias, found)
    }
    this.present = present
    this.refuseCircles()
  }

  get members(): string[] {
    return [...this.present.keys()].filter((alias) => alias !== this.stage)
  }

  /** The stage itself is left out: what follows there is nearly always its camera, which carries nobody. */
  under(member: string): string[] {
    return this.beneath(member).filter((alias) => alias !== this.stage)
  }

  get controls(): Control[] {
    return this.assemblies.flatMap(({ controls }) => controls.map(([target, control]) => ({ ...control, target })))
  }

  get parts(): string[] {
    return this.assemblies.flatMap(({ parts }) => parts)
  }

  get marks(): string[] {
    return this.assemblies.flatMap(({ marks }) => marks)
  }

  /** Every shape there is to build, the set first, each under its own path and after whatever it is inside. */
  resolve(): Record<string, ResolvedPart> {
    const resolved = new Map<string, ResolvedPart>()
    for (const [alias, present] of this.present) {
      for (const piece of present.assembly.pieces) {
        const { options: containers = {} } = resolved.get(piece.path.replace(/\.[^.]+$/, '')) ?? {}
        resolved.set(piece.path, this.resolvePiece(alias, present, piece, containers))
      }
    }
    return Object.fromEntries(resolved)
  }

  /** The same shapes, and what the film takes each to mean. */
  uses(shapes: Readonly<Record<string, ResolvedPart>>): ResourceUse[] {
    return Object.entries(shapes).map(([path, { id, options, surfaces }]) => {
      const fits = this.present.get(path)?.told.fits
      return { id, options, surfaces, ...(fits === undefined ? {} : { fits }) }
    })
  }

  requirePart(target: string): void {
    if (!this.parts.includes(target)) this.setting.report(`"${target}" is not a part`)
  }

  /** The control that reveals a part, and the position to run it to. */
  wayToReveal(target: string, style: string): { readonly target: string; readonly to: string } | undefined {
    const way = this.present.get(ownerOf(target))?.assembly.wayToReveal(target, style)
    if (!way) this.setting.report(`"${target}" cannot be revealed as "${style}"`)
    return way
  }

  private get assemblies(): Assembly[] {
    return [...this.present.values()].map(({ assembly }) => assembly)
  }

  private bring(alias: string, told: Member): Present | undefined {
    const { catalogue, bindings, report } = this.setting
    const found = meant(told, (meaning) => lookUp(bindings, meaning))
    if (!found) {
      report(
        `this look has nothing that fits "${told.fits}", which "${alias}" asks for; its profile binds it, under "bindings"`,
      )
      return undefined
    }
    try {
      const assembly = new Assembly(found.id, alias, catalogue)
      for (const id of misspelt(told, found.id)) report(`"${alias}" has options for "${id}", and gets "${found.id}"`)
      if (told.fits !== undefined && !assembly.claims.includes(told.fits)) {
        report(`"${found.id}" answers for "${told.fits}" in this look, but does not say that it fits it`)
      }
      return { told, options: found.options, assembly }
    } catch (error) {
      report(`"${alias}": ${error instanceof Error ? error.message : error}`)
      return undefined
    }
  }

  private resolvePiece(
    alias: string,
    { told, options }: Present,
    { path, resource, surfaces, settled, open, stand }: Piece,
    containers: Readonly<Record<string, string>>,
  ): ResolvedPart {
    const isOutermost = path === alias
    const handed = Object.entries(settled).map(([name, value]) => [name, containers[handedOn(value) ?? ''] ?? value])
    const chosen = { ...Object.fromEntries(handed), ...this.settle(path, open, isOutermost ? options : {}) }
    const own = told.on === undefined && (told.at ?? told.turn ?? told.size) === undefined ? null : this.standOf(told)
    return {
      id: resource.id,
      options: chosen,
      surfaces,
      stand: isOutermost ? own : stand,
    }
  }

  private standOf({ on, ...place }: Member): ResolvedPart['stand'] {
    if (on === undefined) return { ...standOn('', place), on: null }
    if (!this.marks.includes(on)) this.setting.report(`there is no mark "${on}" to stand on`)
    return standOn(on, place)
  }

  /** The film's choice for every option that is still open, or a shared default, or a problem. */
  private settle(path: string, open: Piece['open'], told: Readonly<Record<string, string>>): Record<string, string> {
    const { report, assume } = this.setting
    for (const name of Object.keys(told)) if (!lookUp(open, name)) report(`"${path}" has no option "${name}" to choose`)
    return Object.fromEntries(
      Object.entries(open).map(([name, { values, default: shared }]) => {
        const said = lookUp(told, name)
        if (said !== undefined && !values.includes(said)) {
          report(`"${path}" has no option ${name}=${said}; it has ${values.join(', ')}`)
        }
        if (said === undefined && shared) {
          const { value, because, approved } = shared
          assume({ what: `"${name}" of "${path}"`, value, because, approved })
        }
        if (said === undefined && !shared) report(`"${path}" does not say its "${name}": ${values.join(', ')}`)
        return [name, said ?? shared?.value ?? '']
      }),
    )
  }

  private refuseCircles(): void {
    for (const alias of this.members) {
      if (this.beneath(alias).includes(alias)) this.setting.report(`"${alias}" stands on something that stands on it`)
    }
  }

  /** Everything that carries a member, the nearest first. In a circle, the member itself is the last. */
  private beneath(alias: string): string[] {
    const found: string[] = []
    let on = this.present.get(alias)?.told.on
    while (on !== undefined && !found.includes(ownerOf(on))) {
      found.push(ownerOf(on))
      on = this.present.get(ownerOf(on))?.told.on
    }
    return found
  }
}
