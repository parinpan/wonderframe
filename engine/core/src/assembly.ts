import { lookUp } from './names'
import {
  type Catalogue,
  type ControlDefinition,
  handedOn,
  isDressed,
  type OptionDefinition,
  type Resource,
  type Shaped,
} from './resource'

/** Where one thing stands on another. */
export interface Stand {
  /** A mark: whose it is, and what it is called. */
  readonly on: string
  readonly at: readonly [number, number, number]
  /** In degrees, around x, then y, then z. */
  readonly turn: readonly [number, number, number]
  readonly size: number
}

/** One shape in an assembly. */
export interface Piece {
  /** Names on the way to it, such as `gate.lamp`. Its parts and controls go by `<path>.<name>`. */
  readonly path: string
  readonly resource: Resource<Shaped>
  /** What its surfaces are for, and what each is for in this look. */
  readonly surfaces: Readonly<Record<string, string>>
  /** Settled by whoever dressed it or put it here. One such as `{finish}` is whatever its container's is. */
  readonly settled: Readonly<Record<string, string>>
  /** What is still to choose. Only the outermost piece has any; a film does not reach inside. */
  readonly open: Readonly<Record<string, OptionDefinition>>
  /** Null for the outermost, which stands wherever the film puts it. */
  readonly stand: Stand | null
}

export interface StandChoice {
  readonly at?: readonly [number, number, number] | undefined
  readonly turn?: readonly [number, number, number] | undefined
  readonly size?: number | undefined
}

const HERE = [0, 0, 0] as const

export function standOn(on: string, { at = HERE, turn = HERE, size = 1 }: StandChoice): Stand {
  return { on, at, turn, size }
}

/** A resource with everything it is made of, however deep. Every name in it is a path from the outermost. */
export class Assembly {
  readonly pieces: readonly Piece[]
  /** What it says it means, in its own name or as the shape underneath. */
  readonly claims: readonly string[]

  /** `name` is what the outermost is called here. Anything that cannot be put together throws. */
  constructor(
    readonly id: string,
    name: string,
    catalogue: Catalogue,
  ) {
    this.pieces = assemble({ id, path: name, options: {}, stand: null }, catalogue, [])
    const [outermost] = this.pieces
    const { fits = [] } = known(id, catalogue).definition
    this.claims = [...fits, ...(outermost?.resource.definition.fits ?? [])]
  }

  get parts(): string[] {
    return this.named(({ parts }) => parts)
  }

  get marks(): string[] {
    return this.named(({ marks = {} }) => marks)
  }

  get controls(): (readonly [target: string, definition: ControlDefinition])[] {
    return this.pieces.flatMap(({ path, resource }) =>
      Object.entries(resource.definition.controls ?? {}).map(
        ([name, definition]) => [`${path}.${name}`, definition] as const,
      ),
    )
  }

  /** The control that reveals a part, and the position to run it to. */
  wayToReveal(target: string, style: string): { readonly target: string; readonly to: string } | undefined {
    const piece = this.pieces.find(
      ({ path }) => target.startsWith(`${path}.`) && !target.slice(path.length + 1).includes('.'),
    )
    const ways = piece && Object.entries(piece.resource.definition.reveals ?? {})
    const [, styles = {}] = ways?.find(([part]) => `${piece?.path}.${part}` === target) ?? []
    const way = Object.hasOwn(styles, style) ? styles[style] : undefined
    return way && { target: `${piece?.path}.${way.control}`, to: way.to }
  }

  private named(names: (definition: Shaped) => Readonly<Record<string, string>>): string[] {
    return this.pieces.flatMap(({ path, resource }) =>
      Object.keys(names(resource.definition)).map((name) => `${path}.${name}`),
    )
  }
}

interface Wanted {
  readonly id: string
  readonly path: string
  readonly options: Readonly<Record<string, string>>
  readonly stand: Stand | null
  /** What it is inside, whose options it may be handed. */
  readonly container?: Shaped
}

/** `within` names the resources that led here, so that one that contains itself is noticed. */
function assemble(
  { id, path, options, stand, container }: Wanted,
  catalogue: Catalogue,
  within: readonly string[],
): Piece[] {
  if (within.includes(id)) throw new Error(`"${id}" ends up containing itself`)
  const undressed = undress(id, catalogue)
  const { resource, worn } = undressed
  const { definition } = resource
  const all = { ...undressed.settled, ...options }
  refuseUnknown(id, resource, all, container)
  refuseUnworn(id, resource, worn)
  const unsettled = Object.entries(definition.options ?? {}).filter(([name]) => !Object.hasOwn(all, name))
  const piece: Piece = {
    path,
    resource,
    surfaces: Object.fromEntries(Object.keys(definition.surfaces).map((role) => [role, lookUp(worn, role) ?? role])),
    settled: all,
    open: Object.fromEntries(unsettled),
    stand,
  }
  const contained = Object.entries(definition.contains ?? {}).flatMap(
    ([name, { id: inner, options: told = {}, on, ...place }]) =>
      assemble(
        {
          id: inner,
          path: `${path}.${name}`,
          options: told,
          stand: standOn(`${path}.${on}`, place),
          container: definition,
        },
        catalogue,
        [...within, id],
      ),
  )
  return [piece, ...contained]
}

type Choices = Readonly<Record<string, string>>

function refuseUnknown(
  id: string,
  { id: shape, definition }: Resource<Shaped>,
  settled: Choices,
  container: Shaped | undefined,
): void {
  for (const [name, value] of Object.entries(settled)) {
    const { values = [] } = definition.options?.[name] ?? {}
    const handed = handedOn(value)
    const possible = handed === undefined ? [value] : (container?.options?.[handed]?.values ?? [value])
    const wrong = possible.find((each) => !values.includes(each))
    if (wrong !== undefined) throw new Error(`"${id}" settles ${name}=${wrong}, which "${shape}" cannot be`)
  }
}

function refuseUnworn(id: string, { id: shape, definition }: Resource<Shaped>, worn: Choices): void {
  const unknown = Object.keys(worn).find((role) => !Object.hasOwn(definition.surfaces, role))
  if (unknown) throw new Error(`"${id}" dresses "${unknown}", which "${shape}" does not have`)
}

/** The shape underneath, and what was done to it. */
function undress(id: string, catalogue: Catalogue) {
  const outer = known(id, catalogue)
  if (!isDressed(outer)) return { resource: outer as Resource<Shaped>, settled: {}, worn: {} }
  const { from, options: settled = {}, surfaces: worn = {} } = outer.definition
  const inner = known(from, catalogue)
  if (isDressed(inner)) throw new Error(`"${id}" dresses "${from}", which is dressed already; dress what is underneath`)
  return { resource: inner as Resource<Shaped>, settled, worn: worn as Readonly<Record<string, string>> }
}

function known(id: string, catalogue: Catalogue): Resource {
  const resource = catalogue.find(id)
  if (resource) return resource
  throw new Error(`there is no "${id}" here`)
}
