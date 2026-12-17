import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { InputSnapshot, RenderCache, type SnapshotFile } from '@wonderframe/cache'
import {
  type Asset,
  type Drawing,
  type Endurance,
  type FrameCost,
  type Inspection,
  type KeptWork,
  type Level,
  type MadeFrom,
  type MeasuredPlaces,
  plateName,
  type Quality,
  type RenderSession,
  type ResourceOwner,
  type ResourceUse,
  type Source,
  type SurfaceDefinition,
  type Survey,
  type SurveyOptions,
  SurveySchema,
} from '@wonderframe/core'
import { type StagePlan, stagePlanOf } from '@wonderframe/standard'
import { z } from 'zod'
import { BlenderProcess, type EngineCommand } from './blender-process'
import { bestPictures, FRAMES, type Gathered } from './kept-pictures'
import { type Asked, type BlenderLook, modulesOf, type StageLook } from './look'
import { EnduranceSchema, PhaseTimesSchema } from './phase-times'
import { QUALITY } from './quality'
import { packageOf, SourceGraph } from './source-graph'

export interface RendererSettings {
  readonly blenderPath: string
  readonly root: string
  /** The folder holding the Python `engine` package and its entry point. */
  readonly enginePath: string
  /** The half of this renderer that tells Blender what to do. */
  readonly sourcePath: string
  readonly owners: readonly ResourceOwner[]
  readonly look: BlenderLook
  /** Plates and surveys, kept by content. Nothing here is ever deleted by a render. */
  readonly cacheFolder: string
}

/** All that one job is made of. Change any of it and the key changes; change anything else and it does not. */
interface Identity {
  readonly key: string
  /** Every file it reads, as private copies. */
  readonly dependencies: readonly SnapshotFile[]
  readonly look: StageLook
  readonly assets: readonly Asset[]
}

/** Opened by the first job that needs it. */
interface Workshop {
  readonly cache: RenderCache
  readonly inputs: InputSnapshot
  readonly sources: SourceGraph
}

const KEY_LENGTH = 16
const BEST_FIRST: readonly Quality[] = ['final', 'draft', 'board']
const VERSIONS_REMEMBERED = 2
const SURVEY = 'survey.json'
const PLACES = 'places.json'
const INSPECTION = 'inspection.json'
/** The form that is a Python module with `build`. */
export const PYTHON = 'blender'
/** And the one that is a glTF file. */
export const MODEL = 'model'
const InspectionSchema = z.strictObject({
  heights: z.array(z.number().nullable()),
  surfaces: z.array(z.string()),
  lamps: z.array(z.string()),
})
const PlacesSchema = z.record(z.string(), z.array(z.tuple([z.number(), z.number(), z.number()])))

/** Plays resolved shots in headless Blender. The only part of Wonderframe that knows Blender exists. */
export class BlenderRenderer implements RenderSession {
  private readonly process: BlenderProcess
  private readonly pythonPath: readonly string[]
  private opened: Promise<Workshop> | undefined

  constructor(private readonly settings: RendererSettings) {
    const { enginePath, look } = settings
    this.pythonPath = [enginePath, look.path]
    this.process = new BlenderProcess(settings.blenderPath, join(settings.enginePath, 'run.py'))
  }

  /** Renders the missing frames. The compositor is given every frame asked for, each under its usual name. */
  async draw(drawing: Drawing, quality: Quality, frames: readonly number[], stop?: AbortSignal): Promise<Source> {
    const shot = stagePlanOf(drawing)
    const { cache } = await this.workshop()
    const made = await this.identify('plates', drawing, quality)
    const frameOf = new Map(frames.map((frame) => [plateName(frame), frame]))
    const kept = await cache.fill(
      { name: `${shot.id}-${quality}`, key: made.key },
      [...frameOf.keys()],
      async (missing, folder) => {
        const work = await cache.work.folder('plates')
        const numbers = missing.map((name) => frameOf.get(name))
        const details = { shot, quality: QUALITY[quality], folder, work, frames: numbers }
        await this.run('plates', made, details, stop)
      },
    )
    const files = Object.fromEntries([...frameOf.keys()].map((name) => [name, join(kept, name)]))
    return { player: FRAMES, files, isKept: true, data: null }
  }

  async survey(drawing: Drawing, { isCalibrated, stop }: SurveyOptions): Promise<Survey> {
    const shot = stagePlanOf(drawing)
    const { cache } = await this.workshop()
    const variant = isCalibrated ? 'calibrated' : 'plain'
    const made = await this.identify('survey', drawing, variant)
    const found = await cache.fill({ name: `${shot.id}-survey`, key: made.key }, [SURVEY], async (_, folder) => {
      const work = await cache.work.folder('survey')
      const details = { shot, folder, work, name: SURVEY, calibrate: isCalibrated }
      await this.run('survey', made, details, stop)
    })
    return readSurvey(found)
  }

  async places(drawing: Drawing, targets: readonly string[], stop?: AbortSignal): Promise<MeasuredPlaces> {
    const shot = stagePlanOf(drawing)
    const { cache } = await this.workshop()
    const made = await this.identify('places', drawing, targets.join(' '))
    const found = await cache.fill({ name: `${shot.id}-places`, key: made.key }, [PLACES], async (_, folder) => {
      const work = await cache.work.folder('places')
      const told = Object.fromEntries(targets.map((target) => [target, toFind(target)]))
      await this.run('places', made, { shot, folder, work, name: PLACES, targets: told }, stop)
    })
    return readPlaces(found, shot)
  }

  /** Builds it by itself, in the film's look, because surfaces are part of its definition. */
  async inspect(asset: Asset, use: ResourceUse, level: Level, stop?: AbortSignal): Promise<Inspection> {
    const { cache } = await this.workshop()
    const made = await this.identifyInspection(asset, use, level)
    const found = await cache.fill(inspectionOf(asset, made), [INSPECTION], async (_, folder) => {
      const work = await cache.work.folder('inspect')
      await this.run('inspect', made, { ...toInspect(asset, use, level), folder, work, name: INSPECTION }, stop)
    })
    return readInspection(found)
  }

  /** The same, if it was made before. */
  readonly kept: KeptWork = {
    survey: async (drawing) => {
      const found = await this.keptFile('survey', drawing, 'plain', SURVEY)
      return found === undefined ? undefined : readSurvey(found)
    },
    places: async (drawing, targets) => {
      const shot = stagePlanOf(drawing)
      const found = await this.keptFile('places', drawing, targets.join(' '), PLACES)
      return found === undefined ? undefined : readPlaces(found, shot)
    },
    pictures: async (drawing, frames) => {
      const shot = stagePlanOf(drawing)
      const current: Gathered[] = []
      const before: Gathered[] = []
      for (const quality of BEST_FIRST) {
        const name = `${shot.id}-${quality}`
        const { key } = await this.identify('plates', drawing, quality)
        current.push(await this.gathered(name, key))
        before.push(...(await this.gatheredBefore(name, key)))
      }
      return bestPictures(frames, current, before)
    },
    inspect: async (asset, use, level) => {
      const { cache } = await this.workshop()
      const found = await cache.find(inspectionOf(asset, await this.identifyInspection(asset, use, level)), [
        INSPECTION,
      ])
      return found === undefined ? undefined : readInspection(found)
    },
  }

  /** A survey decides where labels go, so its code counts too. */
  async madeFrom(drawing: Drawing, quality: Quality): Promise<MadeFrom> {
    const { inputs } = await this.workshop()
    const plates = await this.identify('plates', drawing, quality)
    const survey = await this.identify('survey', drawing, 'plain')
    const { sourcePath } = this.settings
    const entries = await readdir(sourcePath, { withFileTypes: true })
    const own = await Promise.all(
      entries.filter((entry) => entry.isFile()).map(({ name }) => inputs.take(join(sourcePath, name))),
    )
    const files = [...plates.dependencies, ...survey.dependencies, ...own.flatMap((file) => file ?? [])]
    return {
      told: { look: plates.look, quality: QUALITY[quality], promises: plates.assets.map(promisesOf) },
      files: Object.fromEntries(files.map(({ name, sha256 }) => [name, sha256])),
      tools: { Blender: briefly(await this.process.version()) },
    }
  }

  /** Saves the shot as a .blend, to open and look around in. */
  async save(drawing: Drawing): Promise<string> {
    const shot = stagePlanOf(drawing)
    const folder = join(this.settings.cacheFolder, 'blend')
    const file = join(folder, `${shot.id}.blend`)
    const made = await this.identify('plates', drawing, 'final')
    await mkdir(folder, { recursive: true })
    await this.run('plates', made, { shot, quality: QUALITY.final, save: file })
    return file
  }

  async measure(drawing: Drawing, quality: Quality, frames: readonly number[]): Promise<FrameCost> {
    return this.time('measure', drawing, quality, { frames }, PhaseTimesSchema)
  }

  async endure(drawing: Drawing, quality: Quality, count: number): Promise<Endurance> {
    return this.time('endurance', drawing, quality, { count }, EnduranceSchema)
  }

  /** What a stage asks of the look and does not get. */
  lacks(drawing: Drawing): string[] {
    return this.settings.look.lacks(askedBy(drawing))
  }

  /** `variant` is the quality, or whatever else tells two jobs on one shot apart. */
  async identify(command: EngineCommand, drawing: Drawing, variant: string): Promise<Identity> {
    const shot = stagePlanOf(drawing)
    const assets = Object.values(drawing.assets)
    const settings = variant in QUALITY ? QUALITY[variant as Quality] : null
    // A survey comes before every picture, so it is what notices that a definition promises something else now.
    const told = assets.map((asset) => (command === 'survey' ? promisesOf(asset) : [asset.resource.id, asset.form]))
    return this.identityOf(command, [variant, settings, shot, told], this.settings.look.for(askedBy(drawing)), assets)
  }

  /** The same, for one resource by itself. */
  identifyInspection(asset: Asset, use: ResourceUse, level: Level): Promise<Identity> {
    const cast = { it: { surfaces: use.surfaces } }
    const look = this.settings.look.for({ cast, light: null, guide: null, carried: lampsOf([asset]) })
    return this.identityOf('inspect', [toInspect(asset, use, level), promisesOf(asset)], look, [asset])
  }

  /** `told` is all that a job is told besides its look. */
  private async identityOf(
    command: EngineCommand,
    told: readonly unknown[],
    look: StageLook,
    assets: readonly Asset[],
  ): Promise<Identity> {
    const dependencies = await this.dependenciesOf(command, look, assets)
    const hash = createHash('sha256').update(JSON.stringify([...told, look, await this.process.version()]))
    for (const { name, sha256 } of dependencies) hash.update(`${name} ${sha256}\n`)
    return { key: hash.digest('hex').slice(0, KEY_LENGTH), dependencies, look, assets }
  }

  /** The last few versions of a shot that were drawn and are no longer right. */
  private async gatheredBefore(name: string, key: string): Promise<Gathered[]> {
    const { cache } = await this.workshop()
    const others = (await cache.keysOf(name)).filter((other) => other !== key).slice(0, VERSIONS_REMEMBERED)
    return Promise.all(others.map((other) => this.gathered(name, other)))
  }

  private async gathered(name: string, key: string): Promise<Gathered> {
    const { cache } = await this.workshop()
    return { version: `${name}-${key}`, ...(await cache.look({ name, key })) }
  }

  private async keptFile(
    command: 'survey' | 'places',
    drawing: Drawing,
    variant: string,
    file: string,
  ): Promise<string | undefined> {
    const { cache } = await this.workshop()
    const { key } = await this.identify(command, drawing, variant)
    return cache.find({ name: `${stagePlanOf(drawing).id}-${command}`, key }, [file])
  }

  private async dependenciesOf(
    command: EngineCommand,
    look: StageLook,
    assets: readonly Asset[],
  ): Promise<readonly SnapshotFile[]> {
    const { sources, inputs } = await this.workshop()
    const modules = assets.filter(({ form }) => form === PYTHON).map(moduleOf)
    const files = new Set([
      this.process.entryPoint,
      ...(await sources.filesFor([`engine.${command}`, ...modulesOf(look), ...modules])),
      ...assets.flatMap((asset) => [fileOf(asset), ...dataOf(asset)]),
    ])
    return Promise.all(
      [...files].sort().map(async (file) => {
        const copy = await inputs.take(file)
        if (!copy) throw new Error(`${file} is declared but not there`)
        return copy
      }),
    )
  }

  private workshop(): Promise<Workshop> {
    this.opened ??= this.openWorkshop()
    return this.opened
  }

  private async openWorkshop(): Promise<Workshop> {
    const cache = await RenderCache.open(this.settings.cacheFolder)
    const inputs = new InputSnapshot(this.settings.root, await cache.work.folder('inputs'))
    const read = async (file: string) => {
      const copy = (await inputs.take(file))?.copy
      return copy === undefined ? undefined : readFile(copy, 'utf8')
    }
    return { cache, inputs, sources: new SourceGraph(this.pythonPath, resourcesOf(this.settings.owners), read) }
  }

  /** Blender sees the private copies that a job's key was worked out from, and nothing else. */
  private async run(
    command: EngineCommand,
    { dependencies, look, assets }: Identity,
    details: object,
    stop?: AbortSignal,
  ): Promise<void> {
    const { inputs, sources } = await this.workshop()
    const copied = (file: string) => inputs.placeOf(file)
    const files = dependencies.map(({ name }) => join(this.settings.root, name))
    const packages = Object.entries(sources.packagesOf(files)).map(([name, folder]) => [name, copied(folder)])
    const job = {
      ...details,
      look,
      pythonPath: this.pythonPath.map(copied),
      packages: Object.fromEntries(packages),
      assets: Object.fromEntries(assets.map((asset) => [asset.resource.id, toldOf(asset, copied)])),
      dependencies: dependencies.map(({ copy }) => copy),
    }
    return this.process.run(command, job, copied(this.process.entryPoint), stop)
  }

  /** Runs a command that answers with numbers nobody keeps. */
  private async time<Answer>(
    command: EngineCommand,
    drawing: Drawing,
    quality: Quality,
    details: object,
    answer: z.ZodType<Answer>,
  ): Promise<Answer> {
    const made = await this.identify('plates', drawing, quality)
    const timed = await this.identityOf(command, [], made.look, made.assets)
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    try {
      const out = join(folder, 'answer.json')
      const shot = stagePlanOf(drawing)
      await this.run(command, timed, { ...details, shot, quality: QUALITY[quality], folder, out })
      return answer.parse(JSON.parse(await readFile(out, 'utf8')))
    } finally {
      await rm(folder, { recursive: true })
    }
  }
}

/** Enough of what Blender says about its build to tell it from any other. */
function briefly(version: string): string {
  const [name = ''] = version.split('\n', 1)
  const told = (what: string) => new RegExp(`${what}: *(.+)`).exec(version)?.[1] ?? 'unknown'
  return `${name.replace('Blender ', '')}, ${told('build hash')}, built ${told('build date')} ${told('build time')}`
}

/** What a stage asks of a look: its own light, and all that its resources wear and bring along. */
function askedBy(drawing: Drawing): Asked {
  const { cast, light, guide } = stagePlanOf(drawing)
  return { cast, light, guide, carried: lampsOf(Object.values(drawing.assets)) }
}

function lampsOf(assets: readonly Asset[]): string[] {
  return [...new Set(assets.flatMap(({ resource: { definition } }) => Object.keys(definition.lamps ?? {})))].sort()
}

/** What draws a resource, and every name that it must then have. */
function promisesOf({ resource: { id, definition }, form }: Asset) {
  const { parts, marks = {}, controls = {}, surfaces, lamps = {} } = definition
  return {
    id,
    form,
    parts: Object.keys(parts),
    marks: Object.keys(marks),
    controls: Object.keys(controls),
    surfaces: Object.fromEntries(Object.entries(surfaces).map(([role, surface]) => [role, giftsOf(surface)])),
    lamps: Object.keys(lamps),
  }
}

/** What Python needs to know of a resource. */
function toldOf(asset: Asset, copied: (file: string) => string): object {
  const module = asset.form === PYTHON ? moduleOf(asset) : null
  return { ...promisesOf(asset), file: copied(fileOf(asset)), module }
}

/** What a surface gives a look to paint with. */
function giftsOf(surface: SurfaceDefinition): string[] {
  return typeof surface === 'string' ? [] : Object.keys(surface.gives)
}

/** `gate.lamp from owl` is a part, and who sees it. */
function toFind(target: string): object {
  const [part, seenFrom = null] = target.split(' from ')
  return { target: part, seen_from: seenFrom }
}

function toInspect({ resource: { id } }: Asset, { options, surfaces }: ResourceUse, { width, depth }: Level): object {
  return { id, options, surfaces, width, depth }
}

function inspectionOf({ resource: { id } }: Asset, { key }: Identity) {
  return { name: `${id.replace('/', '-')}-inspection`, key }
}

function fileOf({ resource: { id, folder, definition }, form }: Asset): string {
  const file = definition.forms[form]
  if (file === undefined) throw new Error(`"${id}" has no form "${form}"`)
  return join(folder, file)
}

function dataOf({ resource: { folder, definition } }: Asset): string[] {
  return (definition.data ?? []).map((name) => join(folder, name))
}

/** `./gate.py` of `pack/old-gate` is `assets.pack.old_gate.gate`. */
function moduleOf({ resource: { id, definition } }: Asset): string {
  const file = (definition.forms[PYTHON] ?? '').replace(/^\.\//, '').replace(/\.py$/, '')
  return `${packageOf(id)}.${file.replaceAll('/', '.')}`
}

function resourcesOf(owners: readonly ResourceOwner[]): Map<string, string> {
  return new Map(owners.map(({ name, folder }) => [name, join(folder, 'resources')]))
}

async function readSurvey(folder: string): Promise<Survey> {
  return SurveySchema.parse(JSON.parse(await readFile(join(folder, SURVEY), 'utf8')))
}

async function readInspection(folder: string): Promise<Inspection> {
  return InspectionSchema.parse(JSON.parse(await readFile(join(folder, INSPECTION), 'utf8')))
}

async function readPlaces(folder: string, { firstKey }: StagePlan): Promise<MeasuredPlaces> {
  return { firstKey, tracks: PlacesSchema.parse(JSON.parse(await readFile(join(folder, PLACES), 'utf8'))) }
}
