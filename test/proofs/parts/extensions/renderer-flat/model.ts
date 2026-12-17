import { type Frame, STILL, type Turn, type Vector } from './algebra'

/* Reads as much of a glTF model as a film needs: named nodes, what each surface is for, and clips. */

export type Triangle = readonly [Vector, Vector, Vector]

export interface Solid {
  /** What its surface is for. */
  readonly role: string
  readonly triangles: readonly Triangle[]
}

export interface Node {
  readonly name: string
  readonly parent: number | null
  readonly frame: Frame
  readonly solids: readonly Solid[]
}

interface Channel {
  readonly node: number
  readonly path: 'translation' | 'rotation'
  readonly times: readonly number[]
  readonly values: readonly (readonly number[])[]
}

export interface Model {
  readonly nodes: readonly Node[]
  readonly clips: ReadonlyMap<string, readonly Channel[]>
}

/** What is read of a file. glTF has much more. */
interface Told {
  readonly nodes: readonly {
    readonly name: string
    readonly children?: readonly number[]
    readonly translation?: readonly number[]
    readonly rotation?: readonly number[]
    readonly scale?: readonly number[]
    readonly mesh?: number
  }[]
  readonly meshes?: readonly { readonly primitives: readonly Primitive[] }[]
  readonly materials?: readonly { readonly name: string }[]
  readonly animations?: readonly {
    readonly name: string
    readonly samplers: readonly { readonly input: number; readonly output: number }[]
    readonly channels: readonly {
      readonly sampler: number
      readonly target: { readonly node: number; readonly path: string }
    }[]
  }[]
  readonly accessors: readonly {
    readonly bufferView: number
    readonly byteOffset?: number
    readonly componentType: number
    readonly type: string
    readonly count: number
  }[]
  readonly bufferViews: readonly { readonly byteOffset?: number }[]
  readonly buffers?: readonly { readonly uri?: string }[]
  readonly images?: readonly { readonly uri?: string }[]
}
interface Primitive {
  readonly attributes: Readonly<Record<string, number>>
  readonly indices: number
  readonly material: number
}

const WIDTHS: Readonly<Record<string, number>> = { SCALAR: 1, VEC3: 3, VEC4: 4 }
const FLOAT = 5126
const SHORT = 5123
const [BEFORE_TEXT, BEFORE_NUMBERS] = [20, 8]

const at = <Item>(items: readonly Item[] | undefined, index: number): Item => {
  const item = items?.[index]
  if (item === undefined) throw new Error(`this model has no number ${index} where it says that it has`)
  return item
}
const upright = ([x = 0, y = 0, z = 0]: readonly number[]): Vector => [x, -z, y]
const uprightTurn = ([x = 0, y = 0, z = 0, w = 1]: readonly number[]): Turn => [x, -z, y, w]

export function readModel(file: Buffer): Model {
  const textLength = file.readUInt32LE(12)
  const told: Told = JSON.parse(file.toString('utf8', BEFORE_TEXT, BEFORE_TEXT + textLength))
  const numbers = file.subarray(BEFORE_TEXT + textLength + BEFORE_NUMBERS)
  if ([...(told.buffers ?? []), ...(told.images ?? [])].some(({ uri }) => uri !== undefined)) {
    throw new Error('it keeps part of itself in other files; save it as one')
  }

  const rows = (index: number): number[][] => {
    const { bufferView, byteOffset = 0, componentType, type, count } = at(told.accessors, index)
    const start = (at(told.bufferViews, bufferView).byteOffset ?? 0) + byteOffset
    const width = WIDTHS[type] ?? 0
    if (!(width && (componentType === FLOAT || componentType === SHORT))) throw new Error(`cannot read ${type}`)
    const one = (place: number) =>
      componentType === FLOAT ? numbers.readFloatLE(start + place * 4) : numbers.readUInt16LE(start + place * 2)
    return Array.from({ length: count }, (_, row) => Array.from({ length: width }, (_, n) => one(row * width + n)))
  }
  const solid = ({ attributes, indices, material }: Primitive): Solid => {
    const points = rows(attributes.POSITION ?? -1).map(upright)
    const corners = rows(indices).map(([index = -1]) => at(points, index))
    const triangles = Array.from({ length: corners.length / 3 }, (_, index): Triangle => {
      return [at(corners, index * 3), at(corners, index * 3 + 1), at(corners, index * 3 + 2)]
    })
    return { role: at(told.materials, material).name, triangles }
  }
  const nodes = told.nodes.map(({ name, translation = [], rotation, scale: [size = 1] = [], mesh }, index): Node => {
    const parent = told.nodes.findIndex(({ children = [] }) => children.includes(index))
    return {
      name,
      parent: parent < 0 ? null : parent,
      frame: { at: upright(translation), turn: rotation ? uprightTurn(rotation) : STILL, size },
      solids: mesh === undefined ? [] : at(told.meshes, mesh).primitives.map(solid),
    }
  })
  const clips = (told.animations ?? []).map(({ name, samplers, channels }) => {
    const read = channels.map(({ sampler, target: { node, path } }): Channel => {
      if (path !== 'translation' && path !== 'rotation') throw new Error(`cannot move the ${path} of a node`)
      const { input, output } = at(samplers, sampler)
      return { node, path, times: rows(input).map(([time = 0]) => time), values: rows(output) }
    })
    return [name, read] as const
  })
  refuseRivals(clips)
  return { nodes, clips: new Map(clips) }
}

/** Two clips that move the same thing could not be told apart. */
function refuseRivals(clips: readonly (readonly [name: string, channels: readonly Channel[]])[]): void {
  const movers = new Map<string, string>()
  for (const [name, channels] of clips) {
    for (const { node, path } of channels) {
      const other = movers.get(`${node} ${path}`) ?? name
      if (other !== name) throw new Error(`${other} and ${name} both move the same part`)
      movers.set(`${node} ${path}`, name)
    }
  }
}

/** Where every node is, seen from its parent, when each clip is this many seconds in. */
export function posed({ nodes, clips }: Model, seconds: Readonly<Record<string, number>>): Frame[] {
  const frames = nodes.map(({ frame }) => frame)
  for (const [name, channels] of clips) {
    for (const { node, path, times, values } of channels) {
      const value = sampled(times, values, seconds[name] ?? 0)
      const frame = at(frames, node)
      frames[node] =
        path === 'translation' ? { ...frame, at: upright(value) } : { ...frame, turn: normal(uprightTurn(value)) }
    }
  }
  return frames
}

/** Past either end it goes on as it was going, because movements overshoot on purpose. */
function sampled(times: readonly number[], values: readonly (readonly number[])[], time: number): readonly number[] {
  if (times.length < 2) return at(values, 0)
  const following = times.findIndex((each) => each >= time)
  const next = following < 0 ? times.length - 1 : Math.max(1, following)
  const [from, to] = [at(times, next - 1), at(times, next)]
  const later = at(values, next)
  return at(values, next - 1).map((value, index) => value + (at(later, index) - value) * ((time - from) / (to - from)))
}

function normal(turn: Turn): Turn {
  const [x, y, z, w] = turn
  const length = Math.hypot(...turn)
  return [x / length, y / length, z / length, w / length]
}
