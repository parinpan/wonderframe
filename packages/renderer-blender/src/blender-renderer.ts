import { createHash } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import {
  type Catalogue,
  type Profile,
  plateName,
  type ScenePlan,
  type Survey,
  SurveySchema,
} from '@wonderframe/core/production'
import { BlenderProcess, type EngineCommand } from './blender-process'
import { type PhaseTimes, PhaseTimesSchema } from './phase-times'
import { QUALITY, type QualityName } from './quality'
import { SourceGraph } from './source-graph'

export interface RendererSettings {
  readonly blenderPath: string
  readonly root: string
  /** The folder holding the Python `engine` package and its entry point. */
  readonly enginePath: string
  /** Folders holding the library's and the profile's Python packages. */
  readonly extensionPaths: readonly string[]
  /** Plates and surveys, kept by content. Nothing here is ever deleted by a render. */
  readonly cacheFolder: string
}

interface ShotIdentity {
  readonly key: string
  readonly dependencies: readonly string[]
}

const KEY_LENGTH = 16

/** Plays resolved shots in headless Blender. The only part of Wonderframe that knows Blender exists. */
export class BlenderRenderer {
  private readonly process: BlenderProcess
  private readonly pythonPath: readonly string[]
  private readonly sources: SourceGraph

  constructor(
    private readonly settings: RendererSettings,
    private readonly profile: Profile,
  ) {
    this.pythonPath = [settings.enginePath, ...settings.extensionPaths]
    this.process = new BlenderProcess(settings.blenderPath, join(settings.enginePath, 'run.py'))
    this.sources = new SourceGraph(this.pythonPath)
  }

  /** Renders the missing frames of a shot and returns their folder. */
  async plates(
    shot: ScenePlan,
    catalogue: Catalogue,
    quality: QualityName,
    frames: readonly number[] = allFrames(shot),
  ): Promise<string> {
    const { key, dependencies } = await this.identify('plates', shot, catalogue, quality)
    const folder = join(this.settings.cacheFolder, 'plates', shot.id, `${quality}-${key}`)
    const missing = await missingFrom(folder, frames)
    if (missing.length > 0) {
      await this.run('plates', { shot, quality: QUALITY[quality], folder, frames: missing, dependencies })
    }
    return folder
  }

  async survey(shot: ScenePlan, catalogue: Catalogue, isCalibrated = false): Promise<Survey> {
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
  async save(shot: ScenePlan, catalogue: Catalogue, file: string): Promise<void> {
    const { dependencies } = await this.identify('plates', shot, catalogue, 'final')
    await this.run('plates', { shot, quality: QUALITY.final, save: file, dependencies })
  }

  async measure(shot: ScenePlan, quality: 'draft' | 'final', frames: readonly number[]): Promise<PhaseTimes> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    try {
      const out = join(folder, 'times.json')
      await this.run('measure', { shot, quality: QUALITY[quality], folder, frames, out })
      return PhaseTimesSchema.parse(JSON.parse(await readFile(out, 'utf8')))
    } finally {
      await rm(folder, { recursive: true })
    }
  }

  async writeCatalogue(out: string, sourceHash: string): Promise<void> {
    await this.run('catalogue', { out, sourceHash })
  }

  /** What a shot is made of. Change any of it and the key changes; change anything else and it does not. */
  async identify(
    command: EngineCommand,
    shot: ScenePlan,
    catalogue: Catalogue,
    variant: QualityName | 'plain' | 'calibrated',
  ): Promise<ShotIdentity> {
    const dependencies = await this.dependenciesOf(command, shot, catalogue)
    const settings = variant in QUALITY ? QUALITY[variant as QualityName] : null
    const hash = createHash('sha256').update(JSON.stringify([variant, settings, shot, await this.process.version()]))
    for (const file of dependencies) hash.update(relative(this.settings.root, file)).update(await readFile(file))
    return { key: hash.digest('hex').slice(0, KEY_LENGTH), dependencies }
  }

  private async dependenciesOf(command: EngineCommand, shot: ScenePlan, catalogue: Catalogue): Promise<string[]> {
    const parts = [shot.set, ...Object.values(shot.cast)]
    const modules = [`engine.${command}`, this.profile.blenderPackage, ...parts.map(({ module }) => module)]
    const files = new Set([this.process.entryPoint, ...(await this.sources.filesFor(modules))])
    for (const { id, module } of parts) {
      for (const name of catalogue.find(id)?.data ?? []) files.add(await this.sources.besideModule(module, name))
    }
    return [...files].sort()
  }

  private run(command: EngineCommand, details: object): Promise<void> {
    const { root } = this.settings
    return this.process.run(command, {
      root,
      pythonPath: this.pythonPath,
      profile: this.profile.blenderPackage,
      ...details,
    })
  }
}

function allFrames({ durationInFrames }: ScenePlan): number[] {
  return Array.from({ length: durationInFrames }, (_, frame) => frame)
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
