import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { storyboardFrames } from '@wonderframe/compositor/frames'
import {
  type Catalogue,
  type Cut,
  type CutShot,
  FactReview,
  ProductionCompiler,
  type Profile,
  plateName,
  type Survey,
  SurveyReview,
} from '@wonderframe/core/production'
import { BlenderRenderer, type QualityName } from '@wonderframe/renderer-blender'
import { workspace } from '../workspace'
import type { Measurement } from './benchmark'
import { concurrently } from './concurrently'
import { LibraryCatalogue } from './library-catalogue'
import type { ProductionFolder } from './production-folder'
import { type PreparedFilm, RemotionCompositor } from './remotion-compositor'

export type FilmQuality = Exclude<QualityName, 'board'>

interface SurveyedCut {
  readonly cut: Cut
  readonly surveys: readonly Survey[]
  readonly problems: readonly string[]
}

/** Each survey holds a Blender of 1 to 3 GB. */
const SURVEYS_AT_ONCE = 3

/** Takes a production from declaration to picture. Each step refuses to start on a broken one before it. */
export class ProductionStudio {
  private readonly renderer: BlenderRenderer
  private readonly library = new LibraryCatalogue(workspace.library)
  private readonly compositor = new RemotionCompositor({
    studioPath: workspace.studio,
    stageFolder: join(workspace.cache, 'stage'),
  })

  constructor(
    private readonly profile: Profile,
    blenderPath: string,
  ) {
    this.renderer = new BlenderRenderer(
      {
        blenderPath,
        root: workspace.root,
        enginePath: join(workspace.packages, 'renderer-blender/blender'),
        extensionPaths: [join(workspace.library, 'blender'), join(workspace.packages, `profile-${profile.id}/blender`)],
        cacheFolder: workspace.cache,
      },
      profile,
    )
  }

  catalogue(): Promise<Catalogue> {
    return this.library.read()
  }

  refreshLibrary(): Promise<void> {
    return this.library.refresh(this.renderer)
  }

  async compile(folder: ProductionFolder): Promise<Cut> {
    const [production, words, catalogue] = await Promise.all([folder.production(), folder.words(), this.catalogue()])
    const speech = await folder.speech(production, words)
    return new ProductionCompiler(catalogue, this.profile).compile(production, words, speech)
  }

  /** Compiles, checks the facts, then looks through the camera without rendering. */
  async survey(folder: ProductionFolder, options: { readonly isCalibrated?: boolean } = {}): Promise<SurveyedCut> {
    const surveyed = await this.examine(folder, options.isCalibrated)
    refuse(`${folder.id} is not ready`, surveyed.problems)
    return surveyed
  }

  /** Boards are for finding problems, so they are drawn even when the checks object. */
  async storyboard(folder: ProductionFolder): Promise<string> {
    const surveyed = await this.examine(folder)
    for (const problem of surveyed.problems) console.log(`! ${problem}`)
    const film = await this.prepare(folder, surveyed, 'board', storyboardFrames)
    const file = this.outputOf(folder, 'storyboard.png')
    await film.storyboard(file)
    return file
  }

  async film(folder: ProductionFolder, quality: FilmQuality): Promise<string> {
    const surveyed = await this.survey(folder)
    refuse(`${folder.id} would lose its voice`, await folder.unvoicedShots(surveyed.cut))
    const film = await this.prepare(folder, surveyed, quality)
    const file = this.outputOf(folder, `${folder.id}-${quality}.mp4`)
    await film.video(file)
    return file
  }

  /** Single frames, numbered within the whole film. */
  async stills(folder: ProductionFolder, frames: readonly number[], quality: FilmQuality): Promise<string[]> {
    const surveyed = await this.survey(folder)
    const { durationInFrames } = surveyed.cut
    const outside = frames.filter((frame) => !(Number.isInteger(frame) && frame >= 0 && frame < durationInFrames))
    refuse(
      `${folder.id} has frames 0 to ${durationInFrames - 1}`,
      outside.map((frame) => `there is no frame ${frame}`),
    )

    const film = await this.prepare(folder, surveyed, quality, ({ startFrame, scene }) =>
      frames.map((frame) => frame - startFrame).filter((frame) => frame >= 0 && frame < scene.durationInFrames),
    )
    const files: string[] = []
    for (const frame of frames) {
      const file = this.outputOf(folder, `${quality}-${plateName(frame)}`)
      await film.still(file, frame)
      files.push(file)
    }
    return files
  }

  /** Saves a shot as a .blend, to look around in. */
  async open(folder: ProductionFolder, shotId: string): Promise<string> {
    const { shots } = await this.compile(folder)
    const shot = shots.find(({ scene }) => scene.id === shotId)
    if (!shot)
      throw new Error(`${folder.id} has no shot "${shotId}"; it has ${shots.map(({ scene }) => scene.id).join(', ')}`)
    const blends = join(workspace.cache, 'blend')
    await mkdir(blends, { recursive: true })
    const file = join(blends, `${folder.id}-${shotId}.blend`)
    await this.renderer.save(shot.scene, await this.catalogue(), file)
    return file
  }

  async measure(folder: ProductionFolder, quality: FilmQuality): Promise<Measurement[]> {
    const measured: Measurement[] = []
    for (const { scene } of (await this.compile(folder)).shots) {
      const middle = Math.floor(scene.durationInFrames / 2)
      const times = await this.renderer.measure(scene, quality, [middle, middle + 1, middle + 2])
      measured.push({ shot: scene.id, quality, ...times })
    }
    return measured
  }

  private async examine(folder: ProductionFolder, isCalibrated = false): Promise<SurveyedCut> {
    const [cut, catalogue, facts] = await Promise.all([this.compile(folder), this.catalogue(), folder.facts()])
    const surveys = await concurrently(cut.shots, SURVEYS_AT_ONCE, ({ scene }) =>
      this.renderer.survey(scene, catalogue, isCalibrated),
    )
    const problems = new FactReview(catalogue, facts).examine(cut)
    for (const [index, survey] of surveys.entries()) {
      const shot = cut.shots[index]
      if (shot) problems.push(...this.reviewShot(shot, survey))
    }
    return { cut, surveys, problems }
  }

  private reviewShot(shot: CutShot, survey: Survey): string[] {
    const { problems, notes } = new SurveyReview(this.profile).examine(shot, survey)
    for (const note of notes) console.log(`- ${note}`)
    for (const { frame, anchor, rays, pixels } of survey.calibration ?? []) {
      console.log(`- ${shot.scene.id} ${frame} ${anchor}: rays ${rays}, pixels ${pixels}`)
    }
    return problems.map(({ check, text }) => `${text} [${check}]`)
  }

  private async prepare(
    folder: ProductionFolder,
    { cut, surveys }: SurveyedCut,
    quality: QualityName,
    framesOf?: (shot: CutShot) => readonly number[],
  ): Promise<PreparedFilm> {
    const catalogue = await this.catalogue()
    const plateFolders: Record<string, string> = {}
    for (const shot of cut.shots) {
      plateFolders[shot.scene.id] = await this.renderer.plates(shot.scene, catalogue, quality, framesOf?.(shot))
    }
    return this.compositor.prepare({
      name: `${folder.id}-${quality}`,
      cut,
      surveys,
      profile: this.profile,
      plateFolders,
      productionPath: folder.path,
    })
  }

  private outputOf(folder: ProductionFolder, name: string): string {
    return join(workspace.output, folder.id, name)
  }
}

function refuse(why: string, problems: readonly string[]): void {
  if (problems.length > 0) throw new Error(`${why}:\n  ${problems.join('\n  ')}`)
}
