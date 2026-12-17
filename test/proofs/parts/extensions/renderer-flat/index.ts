import { createHash } from 'node:crypto'
import { access, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import {
  type Asset,
  type Drawing,
  type Inspection,
  type Level,
  lookUp,
  type MadeFrom,
  partOf,
  plateName,
  type Quality,
  type Renderer,
  type RenderSession,
  type ResourceUse,
  type Source,
  type Survey,
} from '@wonderframe/core'
import { STAGE, type StagePlan, stagePlanOf } from '@wonderframe/standard'
import { z } from 'zod'
import { Camera, type Eye } from './camera'
import { type Model, readModel } from './model'
import { drawn, meets } from './picture'
import { Scene, type Seen } from './scene'

/*
 * A whole second renderer, for the proofs. It draws flat colours from models, with no Blender and no light. Nobody
 * asked for one, so it is not shipped: it shows that nothing in the engine, a film or a model is made for another.
 */

const ID = 'renderer-flat'
const MODEL = 'model'
const FRAMES = 'frames'
const SIGHT_LINES = 24
const FRAMES_BETWEEN_SIGHTINGS = 4
const SPOTS = 41
const ABOVE_EVERYTHING = 1000

const ColourSchema = z.tuple([z.number(), z.number(), z.number()])
const LookSchema = z.strictObject({ background: ColourSchema, surfaces: z.record(z.string(), ColourSchema) })
type Look = z.infer<typeof LookSchema>
type Box = [left: number, top: number, right: number, bottom: number]

class FlatSession implements RenderSession {
  constructor(
    private readonly look: Look,
    private readonly folder: string,
    private readonly root: string,
  ) {}

  lacks(drawing: Drawing): string[] {
    return rolesIn(drawing)
      .filter((role) => !lookUp(this.look.surfaces, role))
      .map((role) => `no flat colour for "${role}"`)
  }

  async survey(drawing: Drawing): Promise<Survey> {
    const { plan, scene, camera } = await this.open(drawing)
    const parts: Survey['parts'] = {}
    const hidden: Survey['hidden'] = {}
    for (const target of plan.watch) {
      parts[target] = []
      hidden[target] = []
      for (let frame = 0; frame < plan.durationInFrames; frame += 1) {
        const eye = camera.at(frame)
        const box = boxOf(scene, target, frame, eye)
        parts[target].push(box)
        if (frame % FRAMES_BETWEEN_SIGHTINGS === 0 || frame === plan.durationInFrames - 1) {
          hidden[target].push([frame, hiddenShare(scene.seen(frame), scene.isOf(target), eye, box, plan.size)])
        }
      }
    }
    return { shot: plan.id, parts, hidden, seconds: 0 }
  }

  async places(drawing: Drawing, targets: readonly string[]) {
    const { plan, scene } = await this.open(drawing)
    const tracks = targets.map((target) => {
      return [target, plan.elapsed.map((_, key) => scene.middle(target, plan.firstKey + key))] as const
    })
    return { firstKey: plan.firstKey, tracks: Object.fromEntries(tracks) }
  }

  async inspect(asset: Asset, _: ResourceUse, { width, depth }: Level): Promise<Inspection> {
    const { nodes } = await modelOf(asset)
    const alone = { cast: { it: { id: asset.resource.id, options: {}, surfaces: {}, stand: null } }, controls: {} }
    const scene = new Scene(alone as unknown as StagePlan, new Map([[asset.resource.id, await modelOf(asset)]]))
    const triangles = scene.seen(0).flatMap((seen) => seen.triangles)
    const steps = Array.from({ length: SPOTS }, (_, step) => step / (SPOTS - 1) - 0.5)
    const heights = steps.flatMap((x) =>
      steps.map((y) => {
        const from = [x * width, y * depth, ABOVE_EVERYTHING] as const
        const far = Math.min(...triangles.map((each) => meets(each, from, [0, 0, -1]) ?? Number.POSITIVE_INFINITY))
        return Number.isFinite(far) ? ABOVE_EVERYTHING - far : null
      }),
    )
    const surfaces = [...new Set(nodes.flatMap(({ solids }) => solids.map(({ role }) => role)))].sort()
    return { heights, surfaces, lamps: [] }
  }

  async draw(drawing: Drawing, quality: Quality, frames: readonly number[], stop?: AbortSignal): Promise<Source> {
    const { plan, scene, camera, key } = await this.open(drawing)
    const folder = join(this.folder, `${plan.id}-${quality}-${key}`)
    await mkdir(folder, { recursive: true })
    const colourOf = (role: string) => lookUp(this.look.surfaces, role) ?? this.look.background
    const files: Record<string, string> = {}
    for (const frame of frames) {
      stop?.throwIfAborted()
      const file = join(folder, plateName(frame))
      files[plateName(frame)] = file
      if (await exists(file)) continue
      const unfinished = `${file}.${process.pid}.part`
      await writeFile(unfinished, drawn(scene.seen(frame), camera.at(frame), plan.size, colourOf, this.look.background))
      await rename(unfinished, file)
    }
    return { player: FRAMES, files, isKept: true, data: null }
  }

  /** All of this folder, and every model. It has no tool but itself. */
  async madeFrom(drawing: Drawing): Promise<MadeFrom> {
    const own = (await readdir(import.meta.dirname)).filter((name) => name.endsWith('.ts'))
    const files = [...own.map((name) => join(import.meta.dirname, name)), ...Object.values(drawing.assets).map(fileOf)]
    const hashed = files.map(async (file) => {
      const sha256 = createHash('sha256')
        .update(await readFile(file))
        .digest('hex')
      return [relative(this.root, file), sha256] as const
    })
    return { told: this.usedBy(drawing), files: Object.fromEntries(await Promise.all(hashed)), tools: {} }
  }

  /** All of the look that can change this drawing, so that nothing else has it drawn again. */
  private usedBy(drawing: Drawing): unknown[] {
    return [this.look.background, rolesIn(drawing).map((role) => [role, lookUp(this.look.surfaces, role)])]
  }

  private async open(drawing: Drawing) {
    const plan = stagePlanOf(drawing)
    const models = new Map<string, Model>()
    const hash = createHash('sha256').update(JSON.stringify([plan, this.usedBy(drawing)]))
    for (const [id, asset] of Object.entries(drawing.assets)) {
      models.set(id, await modelOf(asset))
      hash.update(await readFile(fileOf(asset)))
    }
    const scene = new Scene(plan, models)
    return { plan, scene, camera: new Camera(plan, scene), key: hash.digest('hex').slice(0, 16) }
  }
}

function rolesIn(drawing: Drawing): string[] {
  const { cast } = stagePlanOf(drawing)
  return [...new Set(Object.values(cast).flatMap(({ surfaces }) => Object.values(surfaces)))].sort()
}

function boxOf(scene: Scene, target: string, frame: number, eye: Eye): Box | null {
  const seen = scene.corners(target, frame).map((corner) => eye.project(corner))
  if (seen.some(([, , far]) => far <= 0)) return null
  const [across, down] = [seen.map(([x]) => x), seen.map(([, y]) => y)]
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)]
}

/** Of the lines of sight that would meet a part, the share that meets something else first. */
function hiddenShare(
  all: readonly Seen[],
  isOfPart: (seen: Seen) => boolean,
  eye: Eye,
  box: Box | null,
  size: StagePlan['size'],
): number {
  if (!box) return 1
  const [left, top, right, bottom] = box
  const nearest = (some: readonly Seen[], way: ReturnType<Eye['through']>) =>
    Math.min(...some.flatMap(({ triangles }) => triangles.flatMap((each) => meets(each, eye.place, way) ?? [])))
  const [own, others] = [all.filter(isOfPart), all.filter((seen) => !isOfPart(seen))]
  let [met, covered] = [0, 0]
  for (let spot = 0; spot < SIGHT_LINES ** 2; spot += 1) {
    const x = left + ((right - left) * ((spot % SIGHT_LINES) + 0.5)) / SIGHT_LINES
    const y = top + ((bottom - top) * (Math.floor(spot / SIGHT_LINES) + 0.5)) / SIGHT_LINES
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) continue
    const way = eye.through(x, y)
    const far = nearest(own, way)
    if (!Number.isFinite(far)) continue
    met += 1
    if (nearest(others, way) < far) covered += 1
  }
  return met === 0 ? 1 : covered / met
}

function fileOf({ resource: { id, folder, definition } }: Asset): string {
  const file = definition.forms[MODEL]
  if (file === undefined) throw new Error(`"${id}" has no model`)
  return join(folder, file)
}

/** Reads a model, and holds it to its definition. */
async function modelOf(asset: Asset): Promise<Model> {
  const { id, definition } = asset.resource
  const { parts, marks = {}, controls = {}, surfaces, options = {} } = definition
  const model = readModel(await readFile(fileOf(asset)))
  const all = model.nodes.map(({ name }) => name)
  const names = new Set(all)
  const twice = all.filter((name, index) => all.indexOf(name) !== index)
  const roles = new Set(model.nodes.flatMap(({ solids }) => solids.map(({ role }) => role)))
  const wrong = [
    ...[...Object.keys(parts), ...Object.keys(marks)].filter((name) => !names.has(name)),
    ...different(Object.keys(controls), [...model.clips.keys()]),
    ...different(Object.keys(surfaces), [...roles]),
    ...Object.keys(options),
    ...twice.filter((name) => Object.hasOwn(parts, name) || Object.hasOwn(marks, name)),
  ]
  if (wrong.length > 0) throw new Error(`${id} is not what its definition says: ${wrong.join(', ')}`)
  return model
}

function different(one: readonly string[], other: readonly string[]): string[] {
  return [...one.filter((name) => !other.includes(name)), ...other.filter((name) => !one.includes(name))]
}

async function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  )
}

const flat: Renderer = {
  id: ID,
  draws: [STAGE],
  reads: [MODEL],
  player: FRAMES,
  start: ({ profile, cacheFolder, root }) =>
    new FlatSession(partOf(profile, ID, LookSchema), join(cacheFolder, 'flat'), root),
}

export default flat
