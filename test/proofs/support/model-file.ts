/*
 * Writes small glTF models, so that a proof can have a prop that no renderer's code draws. Heights are z here, as
 * everywhere in a film. glTF says y.
 */

export type Vector = readonly [number, number, number]
export type Turn = readonly [x: number, y: number, z: number, w: number]

export interface ModelNode {
  readonly name: string
  readonly parent?: string
  readonly at?: Vector
  /** Two opposite corners, and what the surface is for. A node without one is a mark, or holds others. */
  readonly box?: { readonly low: Vector; readonly high: Vector; readonly role: string }
  /** Another node, whose very mesh this one shows too. */
  readonly same?: string
}

/** One thing that a control does to one node, in equal steps as it passes from 0 to 1. */
export type ModelMove =
  | { readonly node: string; readonly slides: readonly Vector[] }
  | { readonly node: string; readonly turns: readonly Turn[] }

export interface Model {
  readonly nodes: readonly ModelNode[]
  readonly clips?: Readonly<Record<string, readonly ModelMove[]>>
  /** A picture that it keeps in another file, which no good model does. */
  readonly picture?: string
}

const FLOAT = 5126
const SHORT = 5123
const [JSON_CHUNK, BINARY_CHUNK] = [0x4e4f534a, 0x004e4942]
const MAGIC = 0x46546c67
const VERSION = 2

const upright = ([x, y, z]: Vector): Vector => [x, z, -y]
const uprightTurn = ([x, y, z, w]: Turn): Turn => [x, z, -y, w]

/** Everything but the first is found from the one before: each face of a box, seen from outside. */
const FACES: readonly (readonly [normal: Vector, corners: readonly Vector[]])[] = [
  [
    [0, 0, 1],
    [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  ],
  [
    [0, 0, -1],
    [
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ],
  ],
  [
    [0, -1, 0],
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  ],
  [
    [0, 1, 0],
    [
      [1, 1, 0],
      [0, 1, 0],
      [0, 1, 1],
      [1, 1, 1],
    ],
  ],
  [
    [1, 0, 0],
    [
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ],
  ],
  [
    [-1, 0, 0],
    [
      [0, 1, 0],
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
    ],
  ],
]
const TWO_TRIANGLES = [0, 1, 2, 0, 2, 3]

/** Numbers go into one long buffer, and everything else says where to find them. */
class Numbers {
  readonly accessors: object[] = []
  readonly views: object[] = []
  private readonly parts: Buffer[] = []
  private length = 0

  floats(type: 'SCALAR' | 'VEC3' | 'VEC4', rows: readonly (readonly number[])[]): number {
    const columns = rows[0]?.map((_, index) => rows.map((row) => row[index] ?? 0)) ?? []
    const bounds = {
      min: columns.map((column) => Math.min(...column)),
      max: columns.map((column) => Math.max(...column)),
    }
    return this.add(Buffer.from(Float32Array.from(rows.flat()).buffer), {
      componentType: FLOAT,
      type,
      count: rows.length,
      ...bounds,
    })
  }

  shorts(values: readonly number[]): number {
    const bytes = Buffer.from(Uint16Array.from(values).buffer)
    return this.add(bytes, { componentType: SHORT, type: 'SCALAR', count: values.length })
  }

  get bytes(): Buffer {
    return Buffer.concat(this.parts)
  }

  private add(bytes: Buffer, accessor: object): number {
    const padded = padTo4(bytes, 0)
    this.views.push({ buffer: 0, byteOffset: this.length, byteLength: bytes.length })
    this.accessors.push({ bufferView: this.views.length - 1, ...accessor })
    this.parts.push(padded)
    this.length += padded.length
    return this.accessors.length - 1
  }
}

/** A whole `.glb`. */
export function modelFile({ nodes, clips = {}, picture }: Model): Buffer {
  const numbers = new Numbers()
  const roles = [...new Set(nodes.flatMap(({ box }) => box?.role ?? []))]
  const boxed = nodes.filter(({ box }) => box)
  const indexOf = (name: string) => nodes.findIndex((node) => node.name === name)
  const childrenOf = (name: string) => nodes.flatMap((node, index) => (node.parent === name ? [index] : []))
  const meshOf = ({ name, box, same = name }: ModelNode) =>
    box || same !== name ? { mesh: boxed.findIndex((each) => each.name === same) } : {}
  const said = {
    asset: { version: '2.0', generator: 'wonderframe test' },
    scene: 0,
    scenes: [{ nodes: nodes.flatMap(({ parent }, index) => (parent === undefined ? [index] : [])) }],
    nodes: nodes.map((node) => ({
      name: node.name,
      ...(node.at ? { translation: upright(node.at) } : {}),
      ...meshOf(node),
      ...(childrenOf(node.name).length > 0 ? { children: childrenOf(node.name) } : {}),
    })),
    meshes: boxed.map(({ name, box }) => ({ name, primitives: box ? [boxMesh(numbers, box, roles)] : [] })),
    materials: roles.map((name) => ({ name })),
    ...(picture ? { images: [{ uri: picture }] } : {}),
    animations: Object.entries(clips).map(([name, moves]) => ({ name, ...clipOf(numbers, moves, indexOf) })),
    accessors: numbers.accessors,
    bufferViews: numbers.views,
    buffers: [{ byteLength: numbers.bytes.length }],
  }
  if (said.animations.length === 0) Reflect.deleteProperty(said, 'animations')
  const text = padTo4(Buffer.from(JSON.stringify(said)), 0x20)
  const body = [chunk(JSON_CHUNK, text), chunk(BINARY_CHUNK, numbers.bytes)]
  const length = body.reduce((sum, { length }) => sum + length, 12)
  return Buffer.concat([words(MAGIC, VERSION, length), ...body])
}

function boxMesh(numbers: Numbers, { low, high, role }: NonNullable<ModelNode['box']>, roles: readonly string[]) {
  const place = ([x, y, z]: Vector): Vector => [x ? high[0] : low[0], y ? high[1] : low[1], z ? high[2] : low[2]]
  const positions = FACES.flatMap(([, corners]) => corners.map((corner) => upright(place(corner))))
  const normals = FACES.flatMap(([normal, corners]) => corners.map(() => upright(normal)))
  const indices = FACES.flatMap((_, face) => TWO_TRIANGLES.map((corner) => face * 4 + corner))
  return {
    attributes: { POSITION: numbers.floats('VEC3', positions), NORMAL: numbers.floats('VEC3', normals) },
    indices: numbers.shorts(indices),
    material: roles.indexOf(role),
  }
}

function clipOf(numbers: Numbers, moves: readonly ModelMove[], indexOf: (name: string) => number) {
  const samplers = moves.map((move) => {
    const rows = 'slides' in move ? move.slides.map(upright) : move.turns.map(uprightTurn)
    const times = rows.map((_, index) => [index / (rows.length - 1)])
    return {
      input: numbers.floats('SCALAR', times),
      interpolation: 'LINEAR',
      output: numbers.floats('slides' in move ? 'VEC3' : 'VEC4', rows),
    }
  })
  const channels = moves.map((move, sampler) => ({
    sampler,
    target: { node: indexOf(move.node), path: 'slides' in move ? 'translation' : 'rotation' },
  }))
  return { samplers, channels }
}

function chunk(kind: number, bytes: Buffer): Buffer {
  return Buffer.concat([words(bytes.length, kind), bytes])
}

function words(...values: number[]): Buffer {
  const bytes = Buffer.alloc(values.length * 4)
  for (const [index, value] of values.entries()) bytes.writeUInt32LE(value, index * 4)
  return bytes
}

function padTo4(bytes: Buffer, filler: number): Buffer {
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, filler)])
}
