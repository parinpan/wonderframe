import { createHash } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import {
  type AssetPack,
  type Catalogue,
  type Endurance,
  type FrameCost,
  plateName,
  type Quality,
  type RenderSession,
  type Resource,
  ResourceSchema,
  type ScenePlan,
  type Survey,
  SurveySchema,
} from '@wonderframe/core'
import { z } from 'zod'
import { BlenderProcess, type EngineCommand } from './blender-process'
import { EnduranceSchema, PhaseTimesSchema } from './phase-times'
import { QUALITY } from './quality'
import { SourceGraph } from './source-graph'

export interface RendererSettings {
  readonly blenderPath: string
  readonly root: string
  /** The folder holding the Python `engine` package and its entry point. */
  readonly enginePath: string
  readonly assets: readonly AssetPack[]
  /** The profile's Python package, and the folder it is in. */
  readonly look: { readonly path: string; readonly package: string }
  /** Plates and surveys, kept by content. Nothing here is ever deleted by a render. */
  readonly cacheFolder: string
}

interface ShotIdentity {
  readonly key: string
  readonly dependencies: readonly string[]
}

const KEY_LENGTH = 16

/** Plays resolved shots in headless Blender. The only part of Wonderframe that knows Blender exists. */
export class BlenderRenderer implements RenderSession {
  private readonly process: BlenderProcess
  private readonly pythonPath: readonly string[]
  private readonly sources: SourceGraph

  constructor(private readonly settings: RendererSettings) {
    const { enginePath, assets, look } = settings
    this.pythonPath = [enginePath, ...assets.map(sourcesOf), look.path]
    this.process = new BlenderProcess(settings.blenderPath, join(settings.enginePath, 'run.py'))
    this.sources = new SourceGraph(this.pythonPath)
  }

  async describe(pack: AssetPack): Promise<Resource[]> {
    return this.ask('catalogue', { pack: pack.id }, z.array(ResourceSchema))
  }

  /** Renders the missing frames of a shot and returns their folder. */
  async plates(shot: ScenePlan, catalogue: Catalogue, quality: Quality, frames: readonly number[]): Promise<string> {
    const { key, dependencies } = await this.identify('plates', shot, catalogue, quality)
    const folder = join(this.settings.cacheFolder, 'plates', shot.id, `${quality}-${key}`)
    const missing = await missingFrom(folder, frames)
    if (missing.length > 0) {
      await this.run('plates', { shot, quality: QUALITY[quality], folder, frames: missing, dependencies })
    }
    return folder
  }

  async survey(
    shot: ScenePlan,
    catalogue: Catalogue,
    { isCalibrated }: { readonly isCalibrated: boolean },
  ): Promise<Survey> {
    const variant = isCalibrated ? 'calibrated' : 'plain'
    const { key, dependencies } = await this.identify('survey', shot, catalogue, variant)
    const folder = join(this.settings.cacheFolder, 'surveys')
    const out = join(folder, `${shot.id}-${key}.json`)
    if (!(await exists(out))) {
      await mkdir(folder, { recursive: true })
      await this.run('survey', { shot, out, calibrate: isCalibrated, dependencies })
    }
    return SurveySchema.parse(JSON.parse(await readFile(out, 'utf8')))
  }

  /** Saves the shot as a .blend, to open and look around in. */
  async save(shot: ScenePlan, catalogue: Catalogue): Promise<string> {
    const folder = join(this.settings.cacheFolder, 'blend')
    const file = join(folder, `${shot.id}.blend`)
    const { dependencies } = await this.identify('plates', shot, catalogue, 'final')
    await mkdir(folder, { recursive: true })
    await this.run('plates', { shot, quality: QUALITY.final, save: file, dependencies })
    return file
  }

  async measure(shot: ScenePlan, quality: Quality, frames: readonly number[]): Promise<FrameCost> {
    return this.ask('measure', { shot, quality: QUALITY[quality], frames }, PhaseTimesSchema)
  }

  async endure(shot: ScenePlan, quality: Quality, count: number): Promise<Endurance> {
    return this.ask('endurance', { shot, quality: QUALITY[quality], count }, EnduranceSchema)
  }

  /** What a shot is made of. Change any of it and the key changes; change anything else and it does not. */
  async identify(
    command: EngineCommand,
    shot: ScenePlan,
    catalogue: Catalogue,
    variant: Quality | 'plain' | 'calibrated',
  ): Promise<ShotIdentity> {
    const dependencies = await this.dependenciesOf(command, shot, catalogue)
    const settings = variant in QUALITY ? QUALITY[variant as Quality] : null
    const hash = createHash('sha256').update(JSON.stringify([variant, settings, shot, await this.process.version()]))
    for (const file of dependencies) hash.update(relative(this.settings.root, file)).update(await readFile(file))
    return { key: hash.digest('hex').slice(0, KEY_LENGTH), dependencies }
  }

  private async dependenciesOf(command: EngineCommand, shot: ScenePlan, catalogue: Catalogue): Promise<string[]> {
    const parts = [shot.set, ...Object.values(shot.cast)]
    const modules = [`engine.${command}`, this.settings.look.package, ...parts.map(({ module }) => module)]
    const files = new Set([this.process.entryPoint, ...(await this.sources.filesFor(modules))])
    for (const { id, module } of parts) {
      for (const name of catalogue.find(id)?.data ?? []) files.add(await this.sources.besideModule(module, name))
    }
    return [...files].sort()
  }

  private run(command: EngineCommand, details: object): Promise<void> {
    const { root, look } = this.settings
    return this.process.run(command, { root, pythonPath: this.pythonPath, look: look.package, ...details })
  }

  /** Runs a command that answers with a file. `folder` is for anything else it needs to write. */
  private async ask<Answer>(command: EngineCommand, details: object, answer: z.ZodType<Answer>): Promise<Answer> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    try {
      const out = join(folder, 'answer.json')
      await this.run(command, { ...details, folder, out })
      return answer.parse(JSON.parse(await readFile(out, 'utf8')))
    } finally {
      await rm(folder, { recursive: true })
    }
  }
}

/** Python in an asset pack lives in `blender/<pack id>/`. */
function sourcesOf({ path }: AssetPack): string {
  return join(path, 'blender')
}

async function missingFrom(folder: string, frames: readonly number[]): Promise<number[]> {
  const isThere = await Promise.all(frames.map((frame) => exists(join(folder, plateName(frame)))))
  return frames.filter((_, index) => !isThere[index])
}

function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  )
}
