import { z } from 'zod'
import type { Control } from './control-tracks'
import type { GivenFile, LayerKind, LayerSettingWith, OpenLayer } from './layer-kind'
import type { Loaded } from './loaded'
import type { Report } from './moment-track'
import { lookUp, ownerOf } from './names'
import { type Layer, LayerSchema, type Shot } from './production'
import type { Rectangle } from './rectangle'
import type { Catalogue } from './resource'
import type { Assume } from './shared-default'
import { type Style, wholePicture } from './style'

/** One layer of a shot, ready for beats to write to. */
export interface PlacedLayer {
  readonly name: string
  readonly layer: Layer
  readonly area: Rectangle
  readonly open: OpenLayer
}

export interface LayerContext {
  readonly catalogue: Catalogue
  readonly style: Style
  readonly loaded: Pick<Loaded, 'layers'>
  /** The film's own files, read beforehand. */
  readonly files: Readonly<Record<string, GivenFile>>
  /** Told of every shared default that a film leans on. */
  readonly assume: Assume
}

/** Every layer has it, so a fade needs no code. No film-maker's taste is in it, so it has no usual speed. */
const OPACITY: Omit<Control, 'target'> = {
  summary: 'From clear to solid',
  positions: { hidden: 0, shown: 1 },
  rest: 'shown',
  mix: 'multiply',
}
const SMALLEST_PX = 2

export const opacityOf = (layer: string): string => `${layer}.opacity`

/** The layers of one shot, and who in it answers to which name. Anything wrong is reported. */
export class ShotLayers {
  readonly all: readonly PlacedLayer[]
  private readonly owners: ReadonlyMap<string, PlacedLayer>

  constructor(
    private readonly shot: Shot,
    private readonly context: LayerContext,
    private readonly report: Report,
  ) {
    this.all = shot.layers.flatMap((layer) => this.place(layer) ?? [])
    const named = this.all.flatMap((placed) =>
      [placed.name, ...placed.open.members].map((name) => [name, placed] as const),
    )
    const names = named.map(([name]) => name)
    for (const name of new Set(names.filter((name, index) => names.indexOf(name) !== index))) {
      report(`two things are called "${name}"; give a layer a "name", or a cast member another one`)
    }
    this.owners = new Map(named)
  }

  get controls(): Control[] {
    return this.all.flatMap(({ name, open }) => [{ ...OPACITY, target: opacityOf(name) }, ...open.controls])
  }

  /** The layer that has a part or a control. */
  having(target: string): PlacedLayer | undefined {
    return this.owners.get(ownerOf(target))
  }

  requirePart(target: string): void {
    if (!this.having(target)?.open.parts.includes(target)) this.report(`"${target}" is not a part of anything here`)
  }

  /** A place can be seen from a member only where one renderer knows both. */
  requireTogether(target: string, member: string): void {
    const owner = this.owners.get(member)
    if (owner && owner === this.having(target)) return
    this.report(`"${target}" cannot be seen from "${member}", which is not on the same layer`)
  }

  private place(layer: Layer): PlacedLayer | undefined {
    const { kind: kindName, name = splitOwner(kindName), area: share } = layer
    const kind = this.context.loaded.layers.get(kindName)
    if (!kind) {
      this.report(`nothing here offers the kind of layer "${kindName}"`)
      return undefined
    }
    const checked = kind.data.strict().safeParse(toldTo(layer))
    if (!checked.success) {
      this.report(`the layer "${name}" was not told properly:\n${z.prettifyError(checked.error)}`)
      return undefined
    }
    const { format, layers: looks } = this.context.style
    const look = kind.look?.safeParse(lookUp(looks, kindName) ?? {})
    if (look?.error) {
      this.report(`the profile is wrong about layers of the kind "${kindName}":\n${z.prettifyError(look.error)}`)
      return undefined
    }
    const area = share ? inPixels(share, format) : wholePicture(format)
    if (Math.min(area.width, area.height) < SMALLEST_PX) this.report(`the layer "${name}" has no room to show`)
    const open = this.open(kind, checked.data, { name, area, look: look?.data })
    return open && { name, layer, area, open }
  }

  private open(
    kind: LayerKind,
    data: Record<string, unknown>,
    {
      name,
      area: { width, height },
      look,
    }: { readonly name: string; readonly area: Rectangle; readonly look: unknown },
  ): OpenLayer | undefined {
    const { catalogue, style, files, assume } = this.context
    const setting: LayerSettingWith<unknown> = {
      name,
      // Neither may hold a dot, so no two layers share an id.
      id: `${this.shot.id}.${name}`,
      size: { width, height },
      style,
      look,
      catalogue,
      file: (path) => lookUp(files, path),
      report: this.report,
      assume,
    }
    try {
      const open = kind.open(data, setting)
      const vague = open.controls.find(({ positions, mix }) => !(positions && mix))
      if (vague) throw new Error(`its control "${vague.target}" does not say its "positions" and "mix"`)
      for (const target of notItsOwn(name, open)) {
        this.report(`the layer "${name}" offers "${target}", which is not its to offer`)
      }
      return open
    } catch (error) {
      this.report(`the layer "${name}" could not be opened: ${error instanceof Error ? error.message : error}`)
      return undefined
    }
  }
}

/** Parts and controls that belong to somebody else. Opacity is the engine's, on every layer. */
function notItsOwn(name: string, { controls, members, parts }: OpenLayer): string[] {
  const own = [name, ...members]
  const offered = [...controls.map(({ target }) => target), ...parts]
  return offered.filter((target) => target === opacityOf(name) || !own.includes(ownerOf(target)))
}

/** What a kind of layer may not ask for, because every layer says it and the engine reads it. */
export function askedTwice({ data }: LayerKind): string[] {
  return Object.keys(data.shape).filter((field) => Object.hasOwn(LayerSchema.shape, field))
}

/** The resources that a film's layers name, so that only those are read. `bound` is what its profile answers a meaning with. */
export function resourcesNeeded(
  shots: readonly Shot[],
  { layers }: Pick<Loaded, 'layers'>,
  bound: Readonly<Record<string, string>>,
): string[] {
  const needed = shots.flatMap((shot) =>
    shot.layers.flatMap((layer) => {
      const kind = layers.get(layer.kind)
      const checked = kind?.data.safeParse(toldTo(layer))
      return checked?.success ? (kind?.uses?.(checked.data, (meaning) => lookUp(bound, meaning)) ?? []) : []
    }),
  )
  return [...new Set(needed)].sort()
}

/** The film's own files that its layers need, so that they can be read before anything is worked out. */
export function filesNeeded(shots: readonly Shot[], { layers }: Pick<Loaded, 'layers'>): string[] {
  const needed = shots.flatMap((shot) =>
    shot.layers.flatMap((layer) => {
      const { mask } = layer
      const kind = layers.get(layer.kind)
      const checked = kind?.data.safeParse(toldTo(layer))
      const own = checked?.success ? (kind?.files?.(checked.data) ?? []) : []
      return mask && 'picture' in mask ? [...own, mask.picture] : own
    }),
  )
  return [...new Set(needed)].sort()
}

/** What a layer says to its kind: all that the engine does not read itself. */
export function toldTo({
  kind: _kind,
  name: _name,
  area: _area,
  mask: _mask,
  renderer: _renderer,
  note: _note,
  ...data
}: Layer) {
  return data
}

function inPixels(share: Rectangle, { width, height }: Pick<Rectangle, 'width' | 'height'>): Rectangle {
  const left = Math.round(share.left * width)
  const top = Math.round(share.top * height)
  return {
    left,
    top,
    width: Math.round((share.left + share.width) * width) - left,
    height: Math.round((share.top + share.height) * height) - top,
  }
}

/** A layer of the kind `owner/chart` is called `chart`, unless the film says. */
function splitOwner(kind: string): string {
  return kind.split('/').at(-1) ?? kind
}
