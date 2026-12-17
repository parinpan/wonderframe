import { type Document, NodeIO, type Primitive } from '@gltf-transform/core'
import type { AssetManifest } from '@wonderframe/core'

const RADIUS_TOLERANCE = 0.005
const CLIP_TOLERANCE_SECONDS = 0.05

type Vertex = readonly [number, number, number]

/** Compares a built GLB with what its manifest promises. */
export class ModelInspection {
  private constructor(
    private readonly manifest: AssetManifest,
    private readonly model: Document,
  ) {}

  static async open(manifest: AssetManifest, glbPath: string): Promise<ModelInspection> {
    return new ModelInspection(manifest, await new NodeIO().read(glbPath))
  }

  problems(): string[] {
    return [...this.nameProblems(), ...this.clipProblems(), ...this.radiusProblems()].map(
      (problem) => `${this.manifest.id}: ${problem}`,
    )
  }

  triangleCount(): number {
    return this.primitives().reduce((sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? 0) / 3, 0)
  }

  /** Area-weighted mean distance from the centre, in kilometres. */
  meanRadiusKm(nodeName: string): number {
    const { vertices, indices } = this.surface(nodeName)
    let weighted = 0
    let totalArea = 0
    for (let i = 0; i < indices.length; i += 3) {
      const corners = [indices[i], indices[i + 1], indices[i + 2]].map((index) => vertices[index ?? -1])
      const [a, b, c] = corners
      if (!(a && b && c)) throw new Error(`broken triangle in ${nodeName}`)
      const area = triangleArea(a, b, c)
      weighted += (area * (Math.hypot(...a) + Math.hypot(...b) + Math.hypot(...c))) / 3
      totalArea += area
    }
    return this.toKm(weighted / totalArea)
  }

  /** Largest extent along an axis, in kilometres. */
  extentKm(nodeName: string, axis: 0 | 1 | 2): number {
    return this.toKm(Math.max(...this.surface(nodeName).vertices.map((vertex) => Math.abs(vertex[axis]))))
  }

  /** Baked brightness of the vertex nearest a place, 0 to 1. */
  brightnessAt(nodeName: string, latitude: number, longitude: number): number {
    const { vertices, primitive } = this.surface(nodeName)
    const colours = primitive.getAttribute('COLOR_0')
    if (!colours) throw new Error(`${nodeName} has no baked brightness`)
    const direction = directionOf(latitude, longitude)
    let nearest = 0
    let best = -Infinity
    vertices.forEach((vertex, index) => {
      const alignment =
        (vertex[0] * direction[0] + vertex[1] * direction[1] + vertex[2] * direction[2]) / Math.hypot(...vertex)
      if (alignment > best) [best, nearest] = [alignment, index]
    })
    return colours.getElement(nearest, [])[0] ?? 0
  }

  private nameProblems(): string[] {
    const root = this.model.getRoot()
    const nodes = new Set(root.listNodes().map((node) => node.getName()))
    const slots = new Set(root.listMaterials().map((material) => material.getName()))
    const declaredSlots = new Set(this.manifest.materials)
    return [
      ...Object.keys({ ...this.manifest.nodes, ...this.manifest.anchors })
        .filter((name) => !nodes.has(name))
        .map((name) => `node "${name}" is missing from the GLB`),
      ...[...nodes].filter((name) => /[.:[\]/]/.test(name)).map((name) => `Three.js would rename node "${name}"`),
      ...[...declaredSlots.difference(slots)].map((slot) => `material slot "${slot}" is missing from the GLB`),
      ...[...slots.difference(declaredSlots)].map((slot) => `material slot "${slot}" is not in the manifest`),
    ]
  }

  private clipProblems(): string[] {
    const built = new Map(
      this.model
        .getRoot()
        .listAnimations()
        .map((clip) => [
          clip.getName(),
          Math.max(...clip.listSamplers().map((sampler) => sampler.getInput()?.getMax([])[0] ?? 0)),
        ]),
    )
    return Object.entries(this.manifest.clips).flatMap(([name, { seconds }]) => {
      const actual = built.get(name)
      if (actual === undefined) return [`clip "${name}" is missing from the GLB`]
      const drift = Math.abs(actual - seconds)
      return drift > CLIP_TOLERANCE_SECONDS ? [`clip "${name}" lasts ${actual}s, not ${seconds}s`] : []
    })
  }

  private radiusProblems(): string[] {
    const { radiiKm, nodes } = this.manifest
    if (!radiiKm) return this.manifest.kind === 'body' ? ['a body needs real radii'] : []
    const surface = ['Ocean', 'Surface'].find((name) => name in nodes)
    if (!surface) return ['a body needs an Ocean or Surface node']
    const measured = this.meanRadiusKm(surface)
    return Math.abs(measured / radiiKm.mean - 1) > RADIUS_TOLERANCE
      ? [`mean radius is ${measured.toFixed(1)} km, not ${radiiKm.mean} km`]
      : []
  }

  private toKm(units: number): number {
    return (units * this.manifest.metresPerUnit) / 1000
  }

  private surface(nodeName: string) {
    const node = this.model
      .getRoot()
      .listNodes()
      .find((candidate) => candidate.getName() === nodeName)
    const primitive = node?.getMesh()?.listPrimitives()[0]
    const positions = primitive?.getAttribute('POSITION')
    const indices = primitive?.getIndices()?.getArray()
    if (!(primitive && positions && indices)) throw new Error(`no mesh at node "${nodeName}"`)
    const vertices = Array.from({ length: positions.getCount() }, (_, index): Vertex => {
      const [x = 0, y = 0, z = 0] = positions.getElement(index, [])
      return [x, y, z]
    })
    return { primitive, vertices, indices }
  }

  private primitives(): Primitive[] {
    return this.model
      .getRoot()
      .listMeshes()
      .flatMap((mesh) => mesh.listPrimitives())
  }
}

/** House convention: 0° longitude on +X, 90° E on -Z, north on +Y. */
function directionOf(latitude: number, longitude: number): Vertex {
  const [lat, lon] = [(latitude * Math.PI) / 180, (longitude * Math.PI) / 180]
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)]
}

function triangleArea(a: Vertex, b: Vertex, c: Vertex): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
  return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
}
