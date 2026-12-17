import { randomUUID } from 'node:crypto'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { WorkFolder } from '@wonderframe/cache'
import {
  type Catalogue,
  type CompositorSession,
  type Cut,
  type CutShot,
  type DrawnLayer,
  type FilmIngredients,
  type FilmInProgress,
  type FilmShot,
  filesNeeded,
  fitProfile,
  gather,
  type Library,
  type Loaded,
  layOutLabels,
  layOutTitles,
  type MeasuredPlaces,
  type PreparedFilm,
  type PreviewWindow,
  type Production,
  ProductionCompiler,
  type Project,
  plateName,
  type Quality,
  type Sight,
  type Standing,
  type Style,
  type Survey,
  SurveyReview,
  type Words,
} from '@wonderframe/core'
import { AssetLibrary } from './asset-library'
import type { LongRun, Measurement } from './benchmark'
import { concurrently } from './concurrently'
import { type Artist, type Commission, drawingOf, LayerWork } from './layer-work'
import { productionSchemaFor } from './production-schema'
import type { ProjectFolder } from './project-folder'
import { Started } from './started'

export type FilmQuality = Exclude<Quality, 'board'>

export interface StudioPlaces {
  readonly root: string
  readonly cacheFolder: string
  readonly outputFolder: string
}

interface SurveyedCut {
  readonly cut: Cut
  readonly sights: Sights
  readonly surveys: readonly Survey[]
  readonly problems: readonly string[]
}

/** What can be said without starting a renderer. */
export interface CheckedCut {
  readonly cut: Cut
  /** Shots that changed since they were last measured, so what the camera sees of them is unknown. */
  readonly unmeasured: readonly string[]
}

/** A cut, held to every standard as far as that is known. */
interface JudgedCut extends CheckedCut {
  readonly sights: Sights
  readonly problems: readonly string[]
  /** Worth saying, and no reason to stop. */
  readonly notes: readonly string[]
}

/** By shot: what a viewer could see of it, where that was measured. */
type Sights = Readonly<Record<string, Sight>>

type MeasurePlaces = (shot: CutShot, catalogue: Catalogue) => Promise<MeasuredPlaces | undefined>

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
  private readonly artists: readonly Artist[]
  private readonly layers: LayerWork
  private readonly composing: Started<CompositorSession>
  private drafts: Promise<WorkFolder> | undefined

  constructor(
    private readonly folder: ProjectFolder,
    private readonly project: Project,
    private readonly places: StudioPlaces,
  ) {
    const { profile, profileFolder, format, assets, renderers, compositor, players } = project
    const context = { root: places.root, cacheFolder: places.cacheFolder, profile, profileFolder }
    this.library = new AssetLibrary(assets)
    this.style = fitProfile(profile, format)
    this.artists = renderers.map(({ name, part }) => {
      const { id, draws, player } = part
      return { name, id, draws, player, work: new Started(() => part.start({ ...context, assets })) }
    })
    this.layers = new LayerWork(this.artists, [...compositor.plays, ...Object.keys(players)])
    this.composing = new Started(() => compositor.start(context))
  }

  private get compositor(): CompositorSession {
    return this.composing.session
  }

  catalogue(): Promise<Catalogue> {
    return this.library.read()
  }

  refreshCatalogue(): Promise<void> {
    return this.library.refresh(this.artists.map(({ work }) => work.session))
  }

  async compile(stop?: AbortSignal): Promise<Cut> {
    return this.compileWith((shot, catalogue) => this.layers.places(shot, catalogue, { isKeptEnough: false, stop }))
  }

  /**
   * Everything that can be checked at once: names, timing, the project's reviews, the narrator's directions, and what
   * the camera sees where that was measured before.
   */
  async check(): Promise<CheckedCut> {
    const { narrator, profile, profileFolder } = this.project
    const speaking = new Started(() => narrator?.start({ ...this.places, profile, profileFolder }) ?? null)
    const compiled = await this.compileFromKept(speaking.objection)
    const { cut, unmeasured, problems, notes } = await this.judge(compiled)
    for (const note of notes) console.log(`- ${note}`)
    refuse(`${this.folder.id} is not ready`, problems)
    return { cut, unmeasured }
  }

  /** Follows only what was measured before, so it starts nothing. */
  compileFromKept(objection?: string): Promise<Cut> {
    return this.compileWith((shot, catalogue) => this.layers.places(shot, catalogue, { isKeptEnough: true }), objection)
  }

  /** The film with the best pictures that were drawn before, and all that is wrong with it. Draws nothing. */
  async asItStands(cut: Cut): Promise<FilmInProgress> {
    const { sights, problems, unmeasured } = await this.judge(cut)
    const catalogue = await this.catalogue()
    const guessed = cut.shots.filter(({ wanted }) => Object.keys(wanted).length > 0)
    const film = await this.assemble(cut, sights, 'preview', async (shot) => {
      const pictures = await this.layers.keptPictures(shot, catalogue)
      return guessed.includes(shot) ? pictures.map((layer) => asGuess(layer, shot)) : pictures
    })
    return {
      ...film,
      problems: [
        ...problems,
        ...(await this.folder.unvoicedShots(cut)),
        ...about('not measured yet, so labels are missing', unmeasured),
        ...about(
          'something moves with a part that was not measured yet, so its movement is a guess',
          guessed.map(({ id }) => id),
        ),
      ],
    }
  }

  /**
   * Draws what is missing for a preview, the quickest first: a few pictures of every shot, while they are measured,
   * then all of it as a draft. Shots that have nothing right to show come before others.
   */
  async improve(cut: Cut, stop: AbortSignal): Promise<void> {
    const catalogue = await this.catalogue()
    const shots = await this.neediestFirst(cut, catalogue)
    const drawAll = async (quality: Quality, framesOf: (shot: CutShot) => readonly number[]) => {
      for (const shot of shots) await this.layers.draw(shot, catalogue, quality, framesOf(shot), stop)
    }
    await Promise.all([
      drawAll('board', ({ durationInFrames }) => this.compositor.boardFrames(durationInFrames)),
      concurrently(shots, SURVEYS_AT_ONCE, async (shot) => {
        if (!stop.aborted) await this.layers.survey(shot, catalogue, { isCalibrated: false, stop })
      }),
    ])
    await drawAll('draft', ({ durationInFrames }) => allFrames(durationInFrames))
  }

  private async neediestFirst({ shots }: Cut, catalogue: Catalogue): Promise<CutShot[]> {
    const needs = await Promise.all(
      shots.map(async (shot) => {
        const layers = await this.layers.keptPictures(shot, catalogue)
        return layers.some(({ standing }) => standing && !standing.includes('right'))
      }),
    )
    return [...shots.filter((_, index) => needs[index]), ...shots.filter((_, index) => !needs[index])]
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
    const film = await this.prepare(surveyed, 'board', (shot) => this.compositor.boardFrames(shot.durationInFrames))
    return this.deliver('storyboard.png', (file) => film.storyboard(file))
  }

  async film(quality: FilmQuality): Promise<string> {
    const film = await this.wholeFilm(quality)
    return this.deliver(`${this.folder.id}-${quality}.mp4`, (file) => film.video(file))
  }

  /** Opens a window in the compositor's own interactive preview. */
  async openWindow(film: FilmInProgress): Promise<PreviewWindow> {
    if (!this.compositor.preview) throw new Error(`${this.project.compositor.id} has no interactive preview`)
    return this.compositor.preview(film)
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

    const film = await this.prepare(surveyed, quality, (shot) =>
      frames.map((frame) => frame - shot.startFrame).filter((frame) => frame >= 0 && frame < shot.durationInFrames),
    )
    const files: string[] = []
    for (const frame of frames) {
      files.push(await this.deliver(`${quality}-${plateName(frame)}`, (file) => film.still(file, frame)))
    }
    return files
  }

  /** Saves a shot in its renderer's own format, to look around in. One file for each layer that is drawn. */
  async open(shotId: string): Promise<string[]> {
    const { shots } = await this.compile()
    const shot = shots.find(({ id }) => id === shotId)
    if (!shot) {
      const known = shots.map(({ id }) => id).join(', ')
      throw new Error(`${this.folder.id} has no shot "${shotId}"; it has ${known}`)
    }
    const files: string[] = []
    for (const { layer, artist } of this.layers.commissions(shot)) {
      if (!artist.work.session.save) throw new Error(`${artist.id} cannot save a shot to open`)
      files.push(await artist.work.session.save(drawingOf(layer), await this.catalogue()))
    }
    return files
  }

  async measure(quality: FilmQuality): Promise<Measurement[]> {
    const measured: Measurement[] = []
    for (const { name, shot, layer, artist } of await this.everythingDrawn()) {
      if (!artist.work.session.measure) throw new Error(`${artist.id} cannot time its frames`)
      const middle = Math.floor(shot.durationInFrames / 2)
      const frames = Array.from({ length: FRAMES_TIMED }, (_, index) => middle + index)
      measured.push({ shot: name, quality, cost: await artist.work.session.measure(drawingOf(layer), quality, frames) })
    }
    return measured
  }

  /** Draws the longest shot for many frames, to see whether a long render slows or swells. */
  async endure(quality: FilmQuality, frames: number): Promise<LongRun> {
    const [longest] = (await this.everythingDrawn()).sort(
      (one, other) => other.shot.durationInFrames - one.shot.durationInFrames,
    )
    if (!longest) throw new Error(`${this.folder.id} has nothing to draw`)
    const { name, layer, artist } = longest
    if (!artist.work.session.endure) throw new Error(`${artist.id} cannot time a long render`)
    return { shot: name, quality, endurance: await artist.work.session.endure(drawingOf(layer), quality, frames) }
  }

  /** Every layer that has to be drawn. It goes by its shot's name, and by its own too where that is not enough. */
  private async everythingDrawn(): Promise<(Commission & { readonly name: string; readonly shot: CutShot })[]> {
    return (await this.compile()).shots.flatMap((shot) => {
      const commissions = this.layers.commissions(shot)
      return commissions.map(({ layer, artist }) => ({
        name: commissions.length > 1 ? `${shot.id}/${layer.name}` : shot.id,
        shot,
        layer,
        artist,
      }))
    })
  }

  private async examine(isCalibrated = false): Promise<SurveyedCut> {
    const [cut, catalogue] = await Promise.all([this.compile(), this.catalogue()])
    const problems = await this.projectReviews(cut, catalogue)
    const surveyed = await concurrently(cut.shots, SURVEYS_AT_ONCE, async (shot) => ({
      shot,
      ...(await this.layers.survey(shot, catalogue, { isCalibrated })),
    }))
    for (const { shot, sight, surveys } of surveyed) {
      const review = this.reviewShot(shot, sight)
      problems.push(...review.problems)
      for (const note of review.notes) console.log(`- ${note}`)
      for (const { calibration = [] } of surveys) {
        for (const { frame, anchor, rays, pixels } of calibration) {
          console.log(`- ${shot.id} ${frame} ${anchor}: rays ${rays}, pixels ${pixels}`)
        }
      }
    }
    const sights = Object.fromEntries(surveyed.map(({ shot, sight }) => [shot.id, sight]))
    return { cut, sights, surveys: surveyed.flatMap(({ surveys }) => surveys), problems }
  }

  /** Compiles once, and again if anything follows something whose places had to be measured first. */
  private async compileWith(measure: MeasurePlaces, objection?: string): Promise<Cut> {
    const [production, words, catalogue] = await this.declaration()
    const speech = await this.folder.speech(production, words, this.style.speech)
    const [loaded, loadedAfresh] = await Promise.all([
      this.loadFor(production, catalogue),
      this.loadFor(production, catalogue, this.project.library.afresh()),
    ])
    const files = await this.folder.files(filesNeeded(production.shots, loaded))
    const compiler = new ProductionCompiler(catalogue, this.style, loaded, loadedAfresh)
    const compile = async (places: Record<string, MeasuredPlaces>) => {
      const { cut, problems } = compiler.attempt(production, words, { speech, files, places })
      const unmet = cut.shots.flatMap((shot) => [...this.layers.mismatches(shot), ...this.layers.lacks(shot)])
      const objections = [...this.artists.map(({ work }) => work.objection), this.composing.objection, objection]
      const all = [...objections.flatMap((each) => each ?? []), ...problems, ...unmet]
      refuse(`${this.folder.id} cannot be made yet`, [...new Set(all)])
      return cut
    }
    const cut = await compile({})
    const places: Record<string, MeasuredPlaces> = {}
    for (const shot of cut.shots) {
      const measured = await measure(shot, catalogue)
      if (measured) places[shot.id] = measured
    }
    return Object.keys(places).length === 0 ? cut : compile(places)
  }

  private loadFor(
    { shots }: Production,
    catalogue: Catalogue,
    library: Library = this.project.library,
  ): Promise<Loaded> {
    const actions = shots.flatMap(({ beats }) => beats.flatMap((beat) => beat.actions))
    const layers = shots.flatMap((shot) => shot.layers.map(({ kind }) => kind))
    const curves = catalogue.all.flatMap(({ drivers }) => Object.values(drivers).flatMap(({ ease }) => ease ?? []))
    return gather({ actions, layers, curves }, library)
  }

  private declaration(): Promise<[Production, Words, Catalogue]> {
    return Promise.all([this.folder.production(), this.folder.words(this.project.language), this.catalogue()])
  }

  private async projectReviews(cut: Cut, catalogue: Catalogue): Promise<string[]> {
    const subject = { cut, catalogue, projectPath: this.folder.path }
    return (await Promise.all(this.project.reviews.map((review) => review.examine(subject)))).flat()
  }

  /** Tells an editor which names exist in this project. */
  async writeSchema(): Promise<void> {
    const [production, words, catalogue] = await this.declaration()
    const loaded = await this.loadFor(production, catalogue)
    const files = await this.folder.files(filesNeeded(production.shots, loaded))
    const { library } = this.project
    const schema = productionSchemaFor({ production, words, catalogue, style: this.style, library, loaded, files })
    const { cacheFolder } = this.places
    await mkdir(cacheFolder, { recursive: true })
    const draft = join(cacheFolder, `${randomUUID()}.json`)
    await writeFile(draft, JSON.stringify(schema))
    await rename(draft, join(cacheFolder, 'production.schema.json'))
  }

  /** Holds a cut to the project's standards, and to clarity wherever it was measured. */
  private async judge(cut: Cut): Promise<JudgedCut> {
    const catalogue = await this.catalogue()
    const problems = await this.projectReviews(cut, catalogue)
    const notes: string[] = []
    const unmeasured: string[] = []
    const sights: Record<string, Sight> = {}
    for (const shot of cut.shots) {
      const sight = await this.layers.knownSight(shot, catalogue)
      if (sight) {
        sights[shot.id] = sight
        const review = this.reviewShot(shot, sight)
        problems.push(...review.problems)
        notes.push(...review.notes)
      } else unmeasured.push(shot.id)
    }
    return { cut, sights, unmeasured, problems, notes }
  }

  private reviewShot(shot: CutShot, sight: Sight): Pick<JudgedCut, 'problems' | 'notes'> {
    const { problems, notes } = new SurveyReview(this.style).examine(shot, sight)
    return { problems: problems.map(({ check, text }) => `${text} [${check}]`), notes }
  }

  private async wholeFilm(quality: FilmQuality): Promise<PreparedFilm> {
    const surveyed = await this.survey()
    refuse(`${this.folder.id} would lose its voice`, await this.folder.unvoicedShots(surveyed.cut))
    return this.prepare(surveyed, quality, ({ durationInFrames }) => allFrames(durationInFrames))
  }

  private async prepare(
    { cut, sights }: SurveyedCut,
    quality: Quality,
    framesOf: (shot: CutShot) => readonly number[],
  ): Promise<PreparedFilm> {
    const catalogue = await this.catalogue()
    return this.compositor.prepare(
      await this.assemble(cut, sights, quality, (shot) => this.layers.draw(shot, catalogue, quality, framesOf(shot))),
    )
  }

  /** Puts words, sound and pictures of every shot together, as plain data. */
  private async assemble(
    cut: Cut,
    sights: Sights,
    name: string,
    layersOf: (shot: CutShot) => Promise<readonly DrawnLayer[]>,
  ): Promise<FilmIngredients> {
    const { style, folder } = this
    const shots: FilmShot[] = []
    for (const shot of cut.shots) {
      const { id, startFrame, durationInFrames, captions, speech } = shot
      const sight = sights[id]
      shots.push({
        id,
        startFrame,
        durationInFrames,
        layers: await layersOf(shot),
        labels: sight ? layOutLabels(shot, sight, style) : [],
        titles: layOutTitles(shot, style),
        captions,
        speech,
      })
    }
    return {
      name: `${style.id}-${name}`,
      durationInFrames: cut.durationInFrames,
      shots,
      style,
      players: this.project.players,
      projectPath: folder.path,
    }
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

/** One line however many shots it is true of, so that it cannot push others out of sight. */
function about(what: string, shots: readonly string[]): string[] {
  return shots.length > 0 ? [`${shots.join(', ')}: ${what}`] : []
}

/** Nothing about a layer is sure while its shot waits for a place. What is worse than a guess stays so. */
function asGuess(layer: DrawnLayer, { durationInFrames }: CutShot): DrawnLayer {
  const { standing = Array<Standing>(durationInFrames).fill('right') } = layer
  return { ...layer, standing: standing.map((state) => (state === 'none' || state === 'old' ? state : 'guess')) }
}

function allFrames(count: number): number[] {
  return Array.from({ length: count }, (_, frame) => frame)
}

function refuse(why: string, problems: readonly string[]): void {
  if (problems.length > 0) throw new Error(`${why}:\n  ${problems.join('\n  ')}`)
}
