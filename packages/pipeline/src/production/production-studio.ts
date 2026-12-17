import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { storyboardFrames } from '@wonderframe/compositor/frames'
import { Catalogue, CatalogueSchema, ProductionCompiler, SurveyReview, type Cut, type Profile, type Survey } from '@wonderframe/core/production'
import type { Measurement } from './benchmark'
import { BlenderRenderer, plateName, type QualityName } from '@wonderframe/renderer-blender'
import { run } from '../run'
import { workspace } from '../workspace'
import type { ProductionFolder } from './production-folder'

interface Surveyed {
  readonly cut: Cut
  readonly surveys: readonly Survey[]
}

/** Takes a production from declaration to picture. Each step refuses to start on a broken one before it. */
export class ProductionStudio {
  private readonly renderer: BlenderRenderer

  constructor(
    private readonly profile: Profile,
    blenderPath: string,
  ) {
    this.renderer = new BlenderRenderer(
      {
        blenderPath,
        root: workspace.root,
        pythonPath: [join(workspace.root, 'packages/renderer-blender/blender'), join(workspace.library, 'blender'), join(workspace.root, `packages/profile-${profile.id}/blender`)],
        cacheFolder: workspace.cache,
      },
      profile,
    )
  }

  async catalogue(): Promise<Catalogue> {
    return new Catalogue(CatalogueSchema.parse(JSON.parse(await readFile(join(workspace.library, 'catalogue.json'), 'utf8'))))
  }

  async refreshLibrary(): Promise<void> {
    await this.renderer.writeCatalogue(join(workspace.library, 'catalogue.json'))
    await writeFile(join(workspace.library, 'src/names.generated.ts'), (await this.catalogue()).toTypeScript())
  }

  async compile(folder: ProductionFolder): Promise<Cut> {
    const [production, words] = [await folder.production(), await folder.words()]
    return new ProductionCompiler(await this.catalogue(), this.profile).compile(production, words, await folder.speech(production, words))
  }

  /** Compiles, then looks through the camera without rendering. Throws when a shot would not read. */
  async survey(folder: ProductionFolder, options: { calibrate?: boolean; tolerant?: boolean } = {}): Promise<Surveyed> {
    const cut = await this.compile(folder)
    const catalogue = await this.catalogue()
    const surveys = await Promise.all(cut.shots.map(({ scene }) => this.renderer.survey(scene, catalogue, options.calibrate)))
    const review = new SurveyReview(this.profile)
    const problems: string[] = []
    for (const [index, shot] of cut.shots.entries()) {
      const survey = surveys[index]
      if (!survey) continue
      const result = review.examine(shot, survey)
      problems.push(...result.problems.map(({ check, text }) => `${text} [${check}]`))
      for (const note of result.notes) console.log(`- ${note}`)
      for (const row of survey.calibration ?? []) console.log(`- ${shot.scene.id} ${row.frame} ${row.anchor}: rays ${row.rays}, pixels ${row.pixels}`)
    }
    if (problems.length > 0) {
      const report = `the camera would not show this clearly:\n  ${problems.join('\n  ')}`
      if (!options.tolerant) throw new Error(report)
      console.log(report)
    }
    return { cut, surveys }
  }

  /** Boards are for finding problems, so they are drawn even when the checks object. */
  async storyboard(folder: ProductionFolder): Promise<string> {
    const surveyed = await this.survey(folder, { tolerant: true })
    const folders = await this.plates(surveyed.cut, 'board', (index) => {
      const shot = surveyed.cut.shots[index]
      return shot ? storyboardFrames(shot) : []
    })
    return this.compose(folder, surveyed, folders, 'storyboard', 'board')
  }

  async film(folder: ProductionFolder, quality: 'draft' | 'final'): Promise<string> {
    const surveyed = await this.survey(folder)
    return this.compose(folder, surveyed, await this.plates(surveyed.cut, quality), 'production', quality)
  }

  /** Full-quality frames, numbered within the whole film. */
  async stills(folder: ProductionFolder, frames: readonly number[], quality: 'draft' | 'final'): Promise<string[]> {
    const surveyed = await this.survey(folder)
    const folders = await this.plates(surveyed.cut, quality, (index) => {
      const shot = surveyed.cut.shots[index]
      if (!shot) return []
      return frames.map((frame) => frame - shot.startFrame).filter((frame) => frame >= 0 && frame < shot.scene.durationInFrames)
    })
    const props = await this.stage(folder, surveyed, folders, quality)
    const files: string[] = []
    for (const frame of frames) {
      const file = join(workspace.output, folder.id, `${quality}-${plateName(frame)}`)
      await this.remotion('still', 'production', file, props, [`--frame=${frame}`])
      files.push(file)
    }
    return files
  }

  async open(folder: ProductionFolder, shotId: string): Promise<string> {
    const scene = (await this.compile(folder)).shots.find((shot) => shot.scene.id === shotId)?.scene
    if (!scene) throw new Error(`${folder.id} has no shot "${shotId}"`)
    const file = join(workspace.cache, 'blend', `${folder.id}-${shotId}.blend`)
    await mkdir(join(workspace.cache, 'blend'), { recursive: true })
    await this.renderer.save(scene, await this.catalogue(), file)
    return file
  }

  async measure(folder: ProductionFolder, quality: 'draft' | 'final'): Promise<Measurement[]> {
    const rows: Measurement[] = []
    for (const { scene } of (await this.compile(folder)).shots) {
      const middle = Math.floor(scene.durationInFrames / 2)
      rows.push({ shot: scene.id, quality, ...(await this.renderer.measure(scene, quality, [middle, middle + 1, middle + 2])) })
    }
    return rows
  }

  private async plates(cut: Cut, quality: QualityName, only?: (index: number) => readonly number[]): Promise<Record<string, string>> {
    const catalogue = await this.catalogue()
    const folders: Record<string, string> = {}
    for (const [index, { scene }] of cut.shots.entries()) folders[scene.id] = await this.renderer.plates(scene, catalogue, quality, only?.(index))
    return folders
  }

  private async compose(folder: ProductionFolder, surveyed: Surveyed, folders: Record<string, string>, composition: 'production' | 'storyboard', quality: QualityName): Promise<string> {
    const props = await this.stage(folder, surveyed, folders, quality)
    const name = composition === 'storyboard' ? 'storyboard.png' : `${folder.id}-${quality}.mp4`
    const file = join(workspace.output, folder.id, name)
    await this.remotion(composition === 'storyboard' ? 'still' : 'render', composition, file, props)
    return file
  }

  /** Gathers exactly the files one film uses. Hard links cost no space, and the cache stays untouched. */
  private async stage(folder: ProductionFolder, { cut, surveys }: Surveyed, folders: Record<string, string>, quality: QualityName) {
    const served = join(workspace.cache, 'stage', `${folder.id}-${quality}`)
    await rm(served, { recursive: true, force: true })
    const plates: Record<string, string> = {}
    for (const { scene } of cut.shots) {
      const from = folders[scene.id] ?? ''
      const to = join(served, scene.id)
      await mkdir(to, { recursive: true })
      for (let frame = 0; frame < scene.durationInFrames; frame += 1) {
        await link(join(from, plateName(frame)), join(to, plateName(frame))).catch((error: NodeJS.ErrnoException) => {
          // Stills and boards render only some frames.
          if (error.code !== 'ENOENT') throw error
        })
      }
      plates[scene.id] = relative(served, to)
    }
    for (const { speech } of cut.shots) {
      if (!speech.audioFile) continue
      await mkdir(join(served, 'narration'), { recursive: true })
      await link(join(folder.path, speech.audioFile), join(served, speech.audioFile))
    }
    const propsFile = join(workspace.cache, 'stage', `${folder.id}-${quality}.json`)
    await writeFile(propsFile, JSON.stringify({ cut, surveys, profile: this.profile, plates }))
    return { served, propsFile }
  }

  private async remotion(command: 'render' | 'still', composition: string, file: string, { served, propsFile }: { served: string; propsFile: string }, extra: readonly string[] = []) {
    await run('npx', ['remotion', command, 'src/productions.tsx', composition, file, `--public-dir=${served}`, `--props=${propsFile}`, '--log=error', ...extra], workspace.studio)
  }
}
