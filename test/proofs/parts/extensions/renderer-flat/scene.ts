import type { StagePlan } from '@wonderframe/standard'
import { type Frame, HERE, inDegrees, nested, seenIn, type Vector, within } from './algebra'
import { type Model, posed, type Triangle } from './model'

/** Something to see: whose it is, what its surface is for in this look, and where its triangles are now. */
export interface Seen {
  readonly path: string
  readonly node: number
  readonly role: string
  readonly triangles: readonly Triangle[]
}

/** Every shape of a stage, with everything where it is on one frame. */
export class Scene {
  constructor(
    private readonly plan: StagePlan,
    /** By the id of a resource. */
    private readonly models: ReadonlyMap<string, Model>,
  ) {}

  /** Everything there is to see on a frame. */
  seen(frame: number): Seen[] {
    const worlds = this.worlds(frame)
    return Object.entries(this.plan.cast).flatMap(([path, { id, surfaces }]) =>
      this.model(id).nodes.flatMap(({ solids }, node) =>
        solids.map(({ role, triangles }) => ({
          path,
          node,
          role: surfaces[role] ?? role,
          triangles: triangles.map(([a, b, c]): Triangle => {
            const world = worlds.get(path)?.[node] ?? HERE
            return [within(world, a), within(world, b), within(world, c)]
          }),
        })),
      ),
    )
  }

  /** Whether something seen belongs to a part such as `gate.bolt`. A part is a node and everything below it. */
  isOf(target: string): (seen: Pick<Seen, 'path' | 'node'>) => boolean {
    const end = target.lastIndexOf('.')
    const [owner, name] = [target.slice(0, end), target.slice(end + 1)]
    return ({ path, node }) => path === owner && this.below(path, node, name)
  }

  /** The corners of the boxes around everything in a part. */
  corners(target: string, frame: number): Vector[] {
    const worlds = this.worlds(frame)
    const isOfPart = this.isOf(target)
    return Object.entries(this.plan.cast).flatMap(([path, { id }]) =>
      this.model(id).nodes.flatMap(({ solids }, node) => {
        if (solids.length === 0 || !isOfPart({ path, node })) return []
        const points = solids.flatMap(({ triangles }) => triangles.flat())
        return boxAround(points).map((corner) => within(worlds.get(path)?.[node] ?? HERE, corner))
      }),
    )
  }

  /** Of a part, such as `gate.lamp`. Of `gate.lamp from owl`, it is seen from where `owl` was put. */
  middle(target: string, frame: number): Vector {
    const [part = '', seenFrom] = target.split(' from ')
    const [low, high] = ends(this.corners(part, frame))
    const middle: Vector = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2]
    if (seenFrom === undefined) return middle
    const worlds = this.worlds(frame)
    return seenIn(
      this.holder(seenFrom, (path) => worlds.get(path) ?? []),
      middle,
    )
  }

  private worlds(frame: number): ReadonlyMap<string, readonly Frame[]> {
    const { cast, controls, firstKey } = this.plan
    const worlds = new Map<string, readonly Frame[]>()
    const worldsOf = (path: string): readonly Frame[] => {
      const known = worlds.get(path)
      if (known) return known
      const piece = cast[path]
      if (!piece) throw new Error(`nobody is at "${path}"`)
      const model = this.model(piece.id)
      const tracks = Object.entries(controls[path] ?? {})
      const local = posed(
        model,
        Object.fromEntries(tracks.map(([name, track]) => [name, track[frame - firstKey] ?? 0])),
      )
      const placed: Frame[] = []
      const place = (index: number): Frame => {
        const { parent = null } = model.nodes[index] ?? {}
        placed[index] ??= nested(parent === null ? this.holder(path, worldsOf) : place(parent), local[index] ?? HERE)
        return placed[index]
      }
      for (const index of model.nodes.keys()) place(index)
      worlds.set(path, placed)
      return placed
    }
    for (const path of Object.keys(cast)) worldsOf(path)
    return worlds
  }

  /** What a whole shape stands on: a mark of another, a place of its own, or the middle of everything. */
  private holder(path: string, worldsOf: (path: string) => readonly Frame[]): Frame {
    const { stand } = this.plan.cast[path] ?? {}
    if (!stand) return HERE
    const own: Frame = { at: stand.at, turn: inDegrees(stand.turn), size: stand.size }
    if (stand.on === null) return own
    const end = stand.on.lastIndexOf('.')
    const [owner, mark] = [stand.on.slice(0, end), stand.on.slice(end + 1)]
    const { id = '' } = this.plan.cast[owner] ?? {}
    const index = this.model(id).nodes.findIndex(({ name }) => name === mark)
    return nested(worldsOf(owner)[index] ?? HERE, own)
  }

  private below(path: string, node: number, name: string): boolean {
    const { nodes } = this.model(this.plan.cast[path]?.id ?? '')
    for (let at: number | null = node; at !== null; at = nodes[at]?.parent ?? null) {
      if (nodes[at]?.name === name) return true
    }
    return false
  }

  private model(id: string): Model {
    const model = this.models.get(id)
    if (!model) throw new Error(`"${id}" was not given to this renderer`)
    return model
  }
}

function boxAround(points: readonly Vector[]): Vector[] {
  const [low, high] = ends(points)
  return [0, 1, 2, 3, 4, 5, 6, 7].map(
    (corner): Vector => [corner & 1 ? high[0] : low[0], corner & 2 ? high[1] : low[1], corner & 4 ? high[2] : low[2]],
  )
}

function ends(points: readonly Vector[]): [low: Vector, high: Vector] {
  const along = (axis: 0 | 1 | 2) => points.map((point) => point[axis])
  const edge = (pick: (...values: number[]) => number): Vector => [
    pick(...along(0)),
    pick(...along(1)),
    pick(...along(2)),
  ]
  return [edge(Math.min), edge(Math.max)]
}
