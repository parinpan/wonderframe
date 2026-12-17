import { rename } from 'node:fs/promises'
import { join } from 'node:path'
import { WorkFolder } from '@wonderframe/cache'
import {
  type Catalogue,
  type CompositorSession,
  type Cut,
  type CutShot,
  fitProfile,
  layOutLabels,
  type PreparedFilm,
  ProductionCompiler,
  type Project,
  plateName,
  type Quality,
  type RenderSession,
  type Style,
  type Survey,
  SurveyReview,
} from '@wonderframe/core'
import { AssetLibrary } from './asset-library'
import type { LongRun, Measurement } from './benchmark'
import { concurrently } from './concurrently'
import type { ProjectFolder } from './project-folder'

export type FilmQuality = Exclude<Quality, 'board'>

export interface StudioPlaces {
  readonly root: string
  readonly cacheFolder: string
  readonly outputFolder: string
}

interface SurveyedCut {
  readonly cut: Cut
  readonly surveys: readonly Survey[]
  readonly problems: readonly string[]
}

/** Each survey may hold a whole scene in memory, so a few at a time. */
const SURVEYS_AT_ONCE = 3
const FRAMES_TIMED = 3

/**
 * Takes one project from declaration to picture, using only what the project chose.
 * Each step refuses to start on a broken one before it.
 */
export class Studio {
  private readonly library: AssetLibrary
  private readonly style: Style
  private readonly renderer: RenderSession
  private readonly compositor: CompositorSession
  private drafts: Promise<WorkFolder> | undefined

  constructor(
    private readonly folder: ProjectFolder,
    private readonly project: Project,
    private readonly places: StudioPlaces,
  ) {
    const { profile, format, assets, renderer, compositor } = project
    const context = { root: places.root, cacheFolder: places.cacheFolder, profile }
    this.library = new AssetLibrary(assets)
    this.style = fitProfile(profile, format)
    this.renderer = renderer.start({ ...context, assets })
    this.compositor = compositor.start(context)
  }

  catalogue(): Promise<Catalogue> {
    return this.library.read()
  }

  refreshCatalogue(): Promise<void> {
    return this.library.refresh(this.renderer)
  }

  async compile(): Promise<Cut> {
    const [production, words, catalogue] = await Promise.all([
      this.folder.production(),
      this.folder.words(this.project.language),
      this.catalogue(),
    ])
    const speech = await this.folder.speech(production, words, this.style.speech)
    return new ProductionCompiler(catalogue, this.style).compile(production, words, speech)
  }

  /** Compiles, holds the cut to the project's own standards, then looks through the camera without rendering. */
  async survey(options: { readonly isCalibrated?: boolean } = {}): Promise<SurveyedCut> {
    const surveyed = await this.examine(options.isCalibrated)
    refuse(`${this.folder.id} is not ready`, surveyed.problems)
    return surveyed
  }

  /** Boards are for finding problems, so they are drawn even when the checks object. */
  async storyboard(): Promise<string> {
    const surveyed = await this.examine()
    for (const problem of surveyed.problems) console.log(`! ${problem}`)
    const film = await this.prepare(surveyed, 'board', ({ scene }) => this.compositor.boardFrames(scene))
    return this.deliver('storyboard.png', (file) => film.storyboard(file))
  }

  async film(quality: FilmQuality): Promise<string> {
    const film = await this.wholeFilm(quality)
    return this.deliver(`${this.folder.id}-${quality}.mp4`, (file) => film.video(file))
  }

  /** Opens the draft in the compositor's own interactive preview. */
  async preview(): Promise<void> {
    const film = await this.wholeFilm('draft')
    if (!film.preview) throw new Error(`${this.project.compositor.id} has no interactive preview`)
    await film.preview()
  }

  /** Single frames, numbered within the whole film. */
  async stills(frames: readonly number[], quality: FilmQuality): Promise<string[]> {
    const surveyed = await this.survey()
    const { durationInFrames } = surveyed.cut
    const outside = frames.filter((frame) => !(Number.isInteger(frame) && frame >= 0 && frame < durationInFrames))
    refuse(
      `${this.folder.id} has frames 0 to ${durationInFrames - 1}`,
      outside.map((frame) => `there is no frame ${frame}`),
    )

    const film = await this.prepare(surveyed, quality, ({ startFrame, scene }) =>
      frames.map((frame) => frame - startFrame).filter((frame) => frame >= 0 && frame < scene.durationInFrames),
    )
    const files: string[] = []
    for (const frame of frames) {
      files.push(await this.deliver(`${quality}-${plateName(frame)}`, (file) => film.still(file, frame)))
    }
    return files
  }

  /** Saves a shot in the renderer's own format, to look around in. */
  async open(shotId: string): Promise<string> {
    const { shots } = await this.compile()
    const shot = shots.find(({ scene }) => scene.id === shotId)
    if (!shot) {
      const known = shots.map(({ scene }) => scene.id).join(', ')
      throw new Error(`${this.folder.id} has no shot "${shotId}"; it has ${known}`)
    }
    if (!this.renderer.save) throw new Error(`${this.project.renderer.id} cannot save a shot to open`)
    return this.renderer.save(shot.scene, await this.catalogue())
  }

  async measure(quality: FilmQuality): Promise<Measurement[]> {
    const { renderer } = this
    if (!renderer.measure) throw new Error(`${this.project.renderer.id} cannot time its frames`)
    const measured: Measurement[] = []
    for (const { scene } of (await this.compile()).shots) {
      const middle = Math.floor(scene.durationInFrames / 2)
      const frames = Array.from({ length: FRAMES_TIMED }, (_, index) => middle + index)
      measured.push({ shot: scene.id, quality, cost: await renderer.measure(scene, quality, frames) })
    }
    return measured
  }

  /** Draws the longest shot for many frames, to see whether a long render slows or swells. */
  async endure(quality: FilmQuality, frames: number): Promise<LongRun> {
    const { renderer } = this
    if (!renderer.endure) throw new Error(`${this.project.renderer.id} cannot time a long render`)
    const [longest] = (await this.compile()).shots
      .map(({ scene }) => scene)
      .sort((one, other) => other.durationInFrames - one.durationInFrames)
    if (!longest) throw new Error(`${this.folder.id} has no shots`)
    return { shot: longest.id, quality, endurance: await renderer.endure(longest, quality, frames) }
  }

  private async examine(isCalibrated = false): Promise<SurveyedCut> {
    const [cut, catalogue] = await Promise.all([this.compile(), this.catalogue()])
    const subject = { cut, catalogue, projectPath: this.folder.path }
    const reviewed = await Promise.all(this.project.reviews.map((review) => review.examine(subject)))
    const surveys = await concurrently(cut.shots, SURVEYS_AT_ONCE, ({ scene }) =>
      this.renderer.survey(scene, catalogue, { isCalibrated }),
    )
    const problems = reviewed.flat()
    for (const [index, survey] of surveys.entries()) {
      const shot = cut.shots[index]
      if (shot) problems.push(...this.reviewShot(shot, survey))
    }
    return { cut, surveys, problems }
  }

  private reviewShot(shot: CutShot, survey: Survey): string[] {
    const { problems, notes } = new SurveyReview(this.style).examine(shot, survey)
    for (const note of notes) console.log(`- ${note}`)
    for (const { frame, anchor, rays, pixels } of survey.calibration ?? []) {
      console.log(`- ${shot.scene.id} ${frame} ${anchor}: rays ${rays}, pixels ${pixels}`)
    }
    return problems.map(({ check, text }) => `${text} [${check}]`)
  }

  private async wholeFilm(quality: FilmQuality): Promise<PreparedFilm> {
    const surveyed = await this.survey()
    refuse(`${this.folder.id} would lose its voice`, await this.folder.unvoicedShots(surveyed.cut))
    return this.prepare(surveyed, quality, ({ scene }) => allFrames(scene.durationInFrames))
  }

  private async prepare(
    { cut, surveys }: SurveyedCut,
    quality: Quality,
    framesOf: (shot: CutShot) => readonly number[],
  ): Promise<PreparedFilm> {
    const catalogue = await this.catalogue()
    const plateFolders: Record<string, string> = {}
    for (const shot of cut.shots) {
      plateFolders[shot.scene.id] = await this.renderer.plates(shot.scene, catalogue, quality, framesOf(shot))
    }
    const { style, folder } = this
    const name = `${style.id}-${quality}`
    const labels = Object.fromEntries(
      cut.shots.map((shot, index) => {
        const survey = surveys[index]
        return [shot.scene.id, survey ? layOutLabels(shot, survey, style) : []]
      }),
    )
    return this.compositor.prepare({ name, cut, labels, style, plateFolders, projectPath: folder.path })
  }

  /** Written elsewhere on the same disk first, so that a finished file is never replaced by half of one. */
  private async deliver(name: string, write: (file: string) => Promise<void>): Promise<string> {
    const { outputFolder } = this.places
    this.drafts ??= WorkFolder.create(join(outputFolder, '.unfinished'))
    const draft = join(await (await this.drafts).folder('delivery'), name)
    const file = join(outputFolder, name)
    await write(draft)
    await rename(draft, file)
    return file
  }
}

function allFrames(count: number): number[] {
  return Array.from({ length: count }, (_, frame) => frame)
}

function refuse(why: string, problems: readonly string[]): void {
  if (problems.length > 0) throw new Error(`${why}:\n  ${problems.join('\n  ')}`)
}
