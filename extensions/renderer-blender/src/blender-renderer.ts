import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { InputSnapshot, RenderCache, type SnapshotFile } from '@wonderframe/cache'
import {
  type AssetPack,
  type Catalogue,
  type Drawing,
  type Endurance,
  type FrameCost,
  type KeptWork,
  type MeasuredPlaces,
  plateName,
  type Quality,
  type RenderSession,
  type Resource,
  ResourceSchema,
  type Source,
  type Survey,
  type SurveyOptions,
  SurveySchema,
} from '@wonderframe/core'
import { type StagePlan, stagePlanOf } from '@wonderframe/standard'
import { z } from 'zod'
import { BlenderProcess, type EngineCommand } from './blender-process'
import { bestPictures, FRAMES, type Gathered } from './kept-pictures'
import { type BlenderLook, modulesOf } from './look'
import { EnduranceSchema, PhaseTimesSchema } from './phase-times'
import { QUALITY } from './quality'
import { SourceGraph } from './source-graph'

export interface RendererSettings {
  readonly blenderPath: string
  readonly root: string
  /** The folder holding the Python `engine` package and its entry point. */
  readonly enginePath: string
  readonly assets: readonly AssetPack[]
  readonly look: BlenderLook
  /** Plates and surveys, kept by content. Nothing here is ever deleted by a render. */
  readonly cacheFolder: string
}

interface ShotIdentity {
  readonly key: string
  /** Everything the shot is made of, as private copies. */
  readonly dependencies: readonly SnapshotFile[]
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
const PlacesSchema = z.record(z.string(), z.array(z.tuple([z.number(), z.number(), z.number()])))

/** Plays resolved shots in headless Blender. The only part of Wonderframe that knows Blender exists. */
export class BlenderRenderer implements RenderSession {
  private readonly process: BlenderProcess
  private readonly pythonPath: readonly string[]
  private opened: Promise<Workshop> | undefined

  constructor(private readonly settings: RendererSettings) {
    const { enginePath, assets, look } = settings
    this.pythonPath = [enginePath, ...assets.map(sourcesOf), look.path]
    this.process = new BlenderProcess(settings.blenderPath, join(settings.enginePath, 'run.py'))
  }

  async describe(pack: AssetPack): Promise<Resource[]> {
    return this.ask('catalogue', { pack: pack.id }, z.array(ResourceSchema))
  }

  /** Renders the missing frames. The compositor is given every frame asked for, each under its usual name. */
  async draw(
    drawing: Drawing,
    catalogue: Catalogue,
    quality: Quality,
    frames: readonly number[],
    stop?: AbortSignal,
  ): Promise<Source> {
    const shot = stagePlanOf(drawing)
    const { cache } = await this.workshop()
    const { key, dependencies } = await this.identify('plates', shot, catalogue, quality)
    const frameOf = new Map(frames.map((frame) => [plateName(frame), frame]))
    const kept = await cache.fill(
      { name: `${shot.id}-${quality}`, key },
      [...frameOf.keys()],
      async (missing, folder) => {
        const work = await cache.work.folder('plates')
        const numbers = missing.map((name) => frameOf.get(name))
        const details = { shot, quality: QUALITY[quality], folder, work, frames: numbers }
        await this.runOnCopies('plates', dependencies, details, stop)
      },
    )
    const files = Object.fromEntries([...frameOf.keys()].map((name) => [name, join(kept, name)]))
    return { player: FRAMES, files, isKept: true, data: null }
  }

  async survey(drawing: Drawing, catalogue: Catalogue, { isCalibrated, stop }: SurveyOptions): Promise<Survey> {
    const shot = stagePlanOf(drawing)
    const { cache } = await this.workshop()
    const variant = isCalibrated ? 'calibrated' : 'plain'
    const { key, dependencies } = await this.identify('survey', shot, catalogue, variant)
    const found = await cache.fill({ name: `${shot.id}-survey`, key }, [SURVEY], async (_, folder) => {
      const work = await cache.work.folder('survey')
      const details = { shot, folder, work, name: SURVEY, calibrate: isCalibrated }
      await this.runOnCopies('survey', dependencies, details, stop)
    })
    return readSurvey(found)
  }

  async places(
    drawing: Drawing,
    catalogue: Catalogue,
    targets: readonly string[],
    stop?: AbortSignal,
  ): Promise<MeasuredPlaces> {
    const shot = stagePlanOf(drawing)
    const { cache } = await this.workshop()
    const { key, dependencies } = await this.identify('places', shot, catalogue, targets.join(' '))
    const found = await cache.fill({ name: `${shot.id}-places`, key }, [PLACES], async (_, folder) => {
      const work = await cache.work.folder('places')
      await this.runOnCopies('places', dependencies, { shot, folder, work, name: PLACES, targets }, stop)
    })
    return readPlaces(found, shot)
  }

  /** The same, if it was made before. */
  readonly kept: KeptWork = {
    survey: async (drawing, catalogue) => {
      const shot = stagePlanOf(drawing)
      const found = await this.keptFile('survey', shot, catalogue, 'plain', SURVEY)
      return found === undefined ? undefined : readSurvey(found)
    },
    places: async (drawing, catalogue, targets) => {
      const shot = stagePlanOf(drawing)
      const found = await this.keptFile('places', shot, catalogue, targets.join(' '), PLACES)
      return found === undefined ? undefined : readPlaces(found, shot)
    },
    pictures: async (drawing, catalogue, frames) => {
      const shot = stagePlanOf(drawing)
      const current: Gathered[] = []
      const before: Gathered[] = []
      for (const quality of BEST_FIRST) {
        const name = `${shot.id}-${quality}`
        const { key } = await this.identify('plates', shot, catalogue, quality)
        current.push(await this.gathered(name, key))
        before.push(...(await this.gatheredBefore(name, key)))
      }
      return bestPictures(frames, current, before)
    },
  }

  /** Saves the shot as a .blend, to open and look around in. */
  async save(drawing: Drawing, catalogue: Catalogue): Promise<string> {
    const shot = stagePlanOf(drawing)
    const folder = join(this.settings.cacheFolder, 'blend')
    const file = join(folder, `${shot.id}.blend`)
    const { dependencies } = await this.identify('plates', shot, catalogue, 'final')
    await mkdir(folder, { recursive: true })
    await this.runOnCopies('plates', dependencies, { shot, quality: QUALITY.final, save: file })
    return file
  }

  async measure(drawing: Drawing, quality: Quality, frames: readonly number[]): Promise<FrameCost> {
    return this.ask('measure', this.timing(drawing, quality, { frames }), PhaseTimesSchema)
  }

  async endure(drawing: Drawing, quality: Quality, count: number): Promise<Endurance> {
    return this.ask('endurance', this.timing(drawing, quality, { count }), EnduranceSchema)
  }

  /** What a stage asks of the look and does not get. */
  lacks(drawing: Drawing): string[] {
    return this.settings.look.lacks(stagePlanOf(drawing))
  }

  /** What a shot is made of. Change any of it and the key changes; change anything else and it does not. */
  async identify(
    command: EngineCommand,
    shot: StagePlan,
    catalogue: Catalogue,
    variant: string,
  ): Promise<ShotIdentity> {
    const dependencies = await this.dependenciesOf(command, shot, catalogue)
    const settings = variant in QUALITY ? QUALITY[variant as Quality] : null
    const made = [variant, settings, shot, this.settings.look.for(shot), await this.process.version()]
    const hash = createHash('sha256').update(JSON.stringify(made))
    for (const { name, sha256 } of dependencies) hash.update(`${name} ${sha256}\n`)
    return { key: hash.digest('hex').slice(0, KEY_LENGTH), dependencies }
  }

  private timing(drawing: Drawing, quality: Quality, more: object): object {
    const shot = stagePlanOf(drawing)
    return { shot, look: this.settings.look.for(shot), quality: QUALITY[quality], ...more }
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
    shot: StagePlan,
    catalogue: Catalogue,
    variant: string,
    file: string,
  ): Promise<string | undefined> {
    const { cache } = await this.workshop()
    const { key } = await this.identify(command, shot, catalogue, variant)
    return cache.find({ name: `${shot.id}-${command}`, key }, [file])
  }

  private async dependenciesOf(
    command: EngineCommand,
    shot: StagePlan,
    catalogue: Catalogue,
  ): Promise<readonly SnapshotFile[]> {
    const { sources, inputs } = await this.workshop()
    const parts = [shot.set, ...Object.values(shot.cast)]
    const looks = modulesOf(this.settings.look.for(shot))
    const modules = [`engine.${command}`, ...looks, ...parts.map(({ module }) => module)]
    const files = new Set([this.process.entryPoint, ...(await sources.filesFor(modules))])
    for (const { id, module } of parts) {
      for (const name of catalogue.find(id)?.data ?? []) files.add(await sources.besideModule(module, name))
    }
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
    return { cache, inputs, sources: new SourceGraph(this.pythonPath, read) }
  }

  /** Runs a command whose result is kept. Blender sees the private copies its key was worked out from, nothing else. */
  private async runOnCopies(
    command: EngineCommand,
    dependencies: readonly SnapshotFile[],
    details: { readonly shot: StagePlan; readonly [name: string]: unknown },
    stop?: AbortSignal,
  ): Promise<void> {
    const { inputs } = await this.workshop()
    const job = {
      look: this.settings.look.for(details.shot),
      pythonPath: this.pythonPath.map((path) => inputs.placeOf(path)),
      dependencies: dependencies.map(({ copy }) => copy),
      ...details,
    }
    return this.process.run(command, job, inputs.placeOf(this.process.entryPoint), stop)
  }

  /** Runs a command that answers with a file. `folder` is for anything else it needs to write. */
  private async ask<Answer>(command: EngineCommand, details: object, answer: z.ZodType<Answer>): Promise<Answer> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    try {
      const out = join(folder, 'answer.json')
      await this.process.run(command, { pythonPath: this.pythonPath, ...details, folder, out })
      return answer.parse(JSON.parse(await readFile(out, 'utf8')))
    } finally {
      await rm(folder, { recursive: true })
    }
  }
}

async function readSurvey(folder: string): Promise<Survey> {
  return SurveySchema.parse(JSON.parse(await readFile(join(folder, SURVEY), 'utf8')))
}

async function readPlaces(folder: string, { firstKey }: StagePlan): Promise<MeasuredPlaces> {
  return { firstKey, tracks: PlacesSchema.parse(JSON.parse(await readFile(join(folder, PLACES), 'utf8'))) }
}

/** Python in an asset pack lives in `blender/<pack id>/`. */
function sourcesOf({ path }: AssetPack): string {
  return join(path, 'blender')
}
