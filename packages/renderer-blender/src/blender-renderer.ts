import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { SurveySchema, type Catalogue, type Profile, type ScenePlan, type Survey } from '@wonderframe/core/production'
import { QUALITY, type QualityName } from './quality'
import { besideModule, SourceGraph } from './source-graph'

export interface RendererSettings {
  readonly blenderPath: string
  readonly root: string
  /** Folders holding the Python packages: the engine, the library and the profile. */
  readonly pythonPath: readonly string[]
  /** Plates and surveys, kept by content. Nothing here is ever deleted by a render. */
  readonly cacheFolder: string
}

export interface PhaseTimes {
  readonly build: number
  readonly warmUp: number
  readonly frame: number
  readonly trace: number
  readonly denoise: number
  readonly syncAndSave: number
  readonly peakMemoryGb: number
}

type Command = 'plates' | 'survey' | 'catalogue' | 'measure'

const KEY_LENGTH = 16

/** Plays resolved shots in headless Blender. The only part of Wonderframe that knows Blender exists. */
export class BlenderRenderer {
  private readonly sources: SourceGraph
  private version: Promise<string> | undefined

  constructor(
    private readonly settings: RendererSettings,
    private readonly profile: Profile,
  ) {
    this.sources = new SourceGraph(settings.pythonPath)
  }

  /** Renders the missing frames of a shot and returns their folder. */
  async plates(scene: ScenePlan, catalogue: Catalogue, quality: QualityName, frames?: readonly number[]): Promise<string> {
    const { key, dependencies } = await this.identify('plates', scene, catalogue, quality)
    const folder = join(this.settings.cacheFolder, 'plates', scene.id, `${quality}-${key}`)
    const wanted = frames ?? Array.from({ length: scene.durationInFrames }, (_, frame) => frame)
    const missing: number[] = []
    for (const frame of wanted) if (!(await exists(join(folder, plateName(frame))))) missing.push(frame)
    if (missing.length > 0) {
      await this.blender('plates', { shot: scene, quality: QUALITY[quality], folder, frames: missing, dependencies })
    }
    return folder
  }

  async survey(scene: ScenePlan, catalogue: Catalogue, calibrate = false): Promise<Survey> {
    const { key, dependencies } = await this.identify('survey', scene, catalogue, calibrate ? 'calibrated' : 'plain')
    const out = join(this.settings.cacheFolder, 'surveys', `${scene.id}-${key}.json`)
    if (!(await exists(out))) {
      await mkdir(join(this.settings.cacheFolder, 'surveys'), { recursive: true })
      await this.blender('survey', { shot: scene, out, calibrate, dependencies })
    }
    return SurveySchema.parse(JSON.parse(await readFile(out, 'utf8')))
  }

  /** Saves the shot as a .blend, to open and look around in. */
  async save(scene: ScenePlan, catalogue: Catalogue, file: string): Promise<void> {
    const { dependencies } = await this.identify('plates', scene, catalogue, 'final')
    await this.blender('plates', { shot: scene, quality: QUALITY.final, save: file, dependencies })
  }

  async measure(scene: ScenePlan, quality: 'draft' | 'final', frames: readonly number[]): Promise<PhaseTimes> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    try {
      const out = join(folder, 'times.json')
      await this.blender('measure', { shot: scene, quality: QUALITY[quality], folder, frames, out })
      return JSON.parse(await readFile(out, 'utf8')) as PhaseTimes
    } finally {
      await rm(folder, { recursive: true })
    }
  }

  async writeCatalogue(out: string): Promise<void> {
    await this.blender('catalogue', { out })
  }

  /** What a shot is made of. Change any of it and the key changes; change anything else and it does not. */
  async identify(command: Command, scene: ScenePlan, catalogue: Catalogue, variant: string): Promise<{ key: string; dependencies: string[] }> {
    const parts = [scene.set, ...Object.values(scene.cast)]
    const files = new Set(await this.sources.filesFor([`engine.${command}`, this.profile.blenderPackage, ...parts.map(({ module }) => module)]))
    files.add(join(this.settings.pythonPath[0] ?? '', 'run.py'))
    for (const { id, module } of parts) {
      for (const name of catalogue.find(id)?.data ?? []) files.add(besideModule(await this.sources.fileOf(module), name))
    }
    const dependencies = [...files].sort()
    const hash = createHash('sha256').update(JSON.stringify([variant, variant in QUALITY && QUALITY[variant as QualityName], scene, await this.blenderVersion()]))
    for (const file of dependencies) hash.update(relative(this.settings.root, file)).update(await readFile(file))
    return { key: hash.digest('hex').slice(0, KEY_LENGTH), dependencies }
  }

  private blenderVersion(): Promise<string> {
    this.version ??= new Promise((done, fail) => {
      const child = spawn(this.settings.blenderPath, ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] })
      let text = ''
      child.stdout.on('data', (part: Buffer) => (text += part.toString()))
      child.once('error', fail)
      child.once('close', () => done(text.split('\n')[0] ?? ''))
    })
    return this.version
  }

  private async blender(command: Command, details: object): Promise<void> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-'))
    const job = join(folder, 'job.json')
    const { root, pythonPath, blenderPath } = this.settings
    await writeFile(job, JSON.stringify({ command, root, pythonPath, profile: this.profile.blenderPackage, ...details }))
    const run = resolve(pythonPath[0] ?? '', 'run.py')
    try {
      await spawnQuietly(blenderPath, ['--background', '--factory-startup', '--quiet', '--python-exit-code', '1', '--python', run, '--', job])
    } finally {
      await rm(folder, { recursive: true })
    }
  }
}

export function plateName(frame: number): string {
  return `${String(frame).padStart(4, '0')}.png`
}

async function exists(file: string): Promise<boolean> {
  return access(file).then(() => true, () => false)
}

/** Shows our own progress lines and, on failure, everything Blender said. */
function spawnQuietly(command: string, args: readonly string[]): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const said: string[] = []
    const listen = (part: Buffer) => {
      for (const line of part.toString().split('\n').filter(Boolean)) {
        said.push(line)
        if (line.startsWith('WF ')) console.log(line.slice(3))
      }
    }
    child.stdout.on('data', listen)
    child.stderr.on('data', listen)
    child.once('error', fail)
    child.once('close', (code) => (code === 0 ? done() : fail(new Error(`Blender stopped with code ${code}:\n${said.slice(-25).join('\n')}`))))
  })
}
