import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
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
  filmStyleOf,
  fitProfile,
  type GivenFile,
  gather,
  type Loaded,
  layOutLabels,
  layOutTitles,
  lookUp,
  type MeasuredPlaces,
  type PreparedFilm,
  type PreviewWindow,
  type Production,
  ProductionCompiler,
  type Project,
  plateName,
  type Quality,
  resourcesNeeded,
  type Sight,
  type Standing,
  type Style,
  type Survey,
  SurveyReview,
  type Words,
} from '@wonderframe/core'
import { z } from 'zod'
import type { LongRun, Measurement } from './benchmark'
import { commitOf, isOurs } from './commit'
import { concurrently } from './concurrently'
import { readData } from './data-file'
import { explained } from './explain'
import { differences, type FilmLock, type FilmState, LockFile } from './film-lock'
import { type LockedParts, silent, stateOf } from './film-state'
import { type Artist, type Claims, type Commission, LayerWork, type MeasureOptions } from './layer-work'
import { productionSchemaFor } from './production-schema'
import type { ProjectFolder } from './project-folder'
import { type Occasion, receiptBeside, receiptOf } from './receipt'
import { ResourceLibrary } from './resource-library'
import { Started } from './started'
import { writeWhole } from './write-whole'

export type FilmQuality = Exclude<Quality, 'board'>

/** Everything that keeps a film from being a final, and what would go on its receipt if nothing does. */
interface Readiness {
  readonly problems: readonly string[]
  /** When each file it is made from was last written to, in milliseconds. */
  readonly written: ReadonlyMap<string, string>
  readonly occasion: Occasion | null
}

/** One still, and what the checks found in its shot. */
export interface Picture {
  readonly file: string
  readonly problems: readonly string[]
}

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
  /** What the film asks for by meaning, and nobody has measured since it changed. */
  readonly unproven: readonly string[]
}

/** A cut, held to every standard as far as that is known. */
interface JudgedCut extends CheckedCut {
  readonly sights: Sights
  readonly problems: readonly string[]
  /** Worth saying, and no reason to stop. */
  readonly notes: readonly string[]
}

/** What a film says, and everything it names. */
interface Declaration {
  readonly production: Production
  readonly words: Words
  readonly catalogue: Catalogue
  /** Resources that nobody has. */
  readonly missing: readonly string[]
  readonly loaded: Loaded
  readonly files: Readonly<Record<string, GivenFile>>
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
  private readonly resources: ResourceLibrary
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
    const { profile, profileFolder, format, owners, renderers, compositor, players } = project
    const context = { root: places.root, cacheFolder: places.cacheFolder, profile, profileFolder }
    this.resources = new ResourceLibrary(owners)
    this.style = fitProfile(profile, format)
    this.artists = renderers.map(({ name, part }) => {
      const { id, draws, player, reads } = part
      return { name, id, draws, player, reads, work: new Started(() => part.start({ ...context, owners })) }
    })
    this.layers = new LayerWork(this.artists, [...compositor.plays, ...Object.keys(players)])
    this.composing = new Started(() => compositor.start(context))
  }

  private get compositor(): CompositorSession {
    return this.composing.session
  }

  /** The resources that are drawn in a cut. */
  async catalogueOf({ shots }: Cut): Promise<Catalogue> {
    const uses = shots.flatMap(({ layers }) => layers.flatMap(({ content }) => content.uses ?? []))
    return (await this.resources.load(uses.map(({ id }) => id))).catalogue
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
    const { cut, unmeasured, unproven, problems, notes } = await this.judge(compiled)
    for (const note of notes) console.log(`- ${note}`)
    refuse(`${this.folder.id} is not ready`, problems)
    return { cut, unmeasured, unproven }
  }

  /** Follows only what was measured before, so it starts nothing. */
  compileFromKept(objection?: string): Promise<Cut> {
    return this.compileWith((shot, catalogue) => this.layers.places(shot, catalogue, { isKeptEnough: true }), objection)
  }

  /** The film with the best pictures that were drawn before, and all that is wrong with it. Draws nothing. */
  async asItStands(cut: Cut): Promise<FilmInProgress> {
    const { sights, problems, unmeasured, unproven } = await this.judge(cut)
    const catalogue = await this.catalogueOf(cut)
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
        ...about('not measured yet', unproven),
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
    const catalogue = await this.catalogueOf(cut)
    const shots = await this.neediestFirst(cut, catalogue)
    const drawAll = async (quality: Quality, framesOf: (shot: CutShot) => readonly number[]) => {
      for (const shot of shots) await this.layers.draw(shot, catalogue, quality, framesOf(shot), stop)
    }
    await Promise.all([
      drawAll('board', ({ durationInFrames }) => this.compositor.boardFrames(durationInFrames)),
      concurrently(shots, SURVEYS_AT_ONCE, async (shot) => {
        if (!stop.aborted) await this.layers.survey(shot, catalogue, { isCalibrated: false, stop })
      }),
      // What is wrong is said when the film is next shown, like everything else that was measured.
      this.claims(cut, catalogue, { isKeptEnough: false, stop }),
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

  /** Low samples, to see how it moves. */
  async draft(): Promise<string> {
    const surveyed = await this.survey()
    refuse(`${this.folder.id} would lose its voice`, await this.folder.unvoicedShots(surveyed.cut))
    const film = await this.prepare(surveyed, 'draft', ({ durationInFrames }) => allFrames(durationInFrames))
    return this.deliver(`${this.folder.id}-draft.mp4`, (file) => film.video(file))
  }

  /**
   * The film itself, or single frames of it, for delivery. It is made only of exactly what was locked and committed, and
   * a receipt beside it says what that was.
   */
  async final(frames?: readonly number[]): Promise<string[]> {
    const surveyed = await this.survey()
    if (frames) this.mustHave(frames, surveyed.cut)
    const { problems, occasion, written } = await this.readiness(surveyed)
    refuse(`${this.folder.id} cannot be a final yet`, problems)
    if (!occasion) throw new Error(`${this.folder.id} has nothing to say on a receipt`)
    const isUnchanged = async () => {
      const now = await this.readiness(surveyed)
      // Somebody may have changed a file, and changed it back after it was drawn from.
      const touched = [...written].filter(([file, at]) => now.written.get(file) !== at)
      refuse(`${this.folder.id} changed while it was drawn, so it was not published`, [
        ...now.problems,
        ...touched.map(([file]) => `written to meanwhile: ${file}`),
        ...(occasion.commit === now.occasion?.commit ? [] : ['there is another commit now']),
      ])
    }
    if (!frames) {
      const film = await this.prepare(surveyed, 'final', ({ durationInFrames }) => allFrames(durationInFrames))
      const deliver = (file: string) => film.video(file)
      return [await this.deliver(`${this.folder.id}-final.mp4`, deliver, { occasion, isUnchanged })]
    }
    return this.single(surveyed, 'final', frames, (name, write) => this.deliver(name, write, { occasion, isUnchanged }))
  }

  /** Everything that decides its pictures and its sound, worked out without drawing it. */
  async madeFrom(): Promise<FilmState> {
    return stateOf(await this.lockedParts(await this.survey()))
  }

  /** Writes down what the film is made from now, and returns what that changes. */
  async lock(): Promise<string[]> {
    const state = await this.madeFrom()
    const file = new LockFile(this.folder.path)
    const before = await file.read().catch((error: unknown) => (error instanceof Error ? error : new Error(`${error}`)))
    if (before instanceof Error) {
      await file.write(state)
      return [`${before.message.split('\n')[0]}; this one replaces it, compared with nothing`]
    }
    refuse(`${this.folder.id} was not locked`, file.objections(before, state))
    await file.write(state)
    return before ? differences(before, state) : ['locked for the first time']
  }

  /** Everything that decides how the film comes out, and where each of it comes from. Draws nothing. */
  async explain(terms: readonly string[]): Promise<string> {
    const { folder, project, places } = this
    const made = await this.compileFromKept().then(
      async (cut) => ({
        cut,
        catalogue: (await this.declaration()).catalogue,
        // One that cannot be read is there, and says why it holds nothing.
        isLocked: await new LockFile(folder.path).read().then(
          (lock) => lock !== undefined,
          () => true,
        ),
        sinceLocked: await this.sinceLocked(cut).catch((error: Error) => [error.message.split('\n')[0] ?? '']),
      }),
      (error: unknown) => ({ objection: error instanceof Error ? error.message : String(error) }),
    )
    return explained(
      {
        root: places.root,
        filmFolder: folder.path,
        called: folder.called,
        choices: await folder.choices(),
        project,
        profile: await readData(join(project.profileFolder, 'profile.json'), z.json()),
        made,
      },
      terms,
    )
  }

  /** What differs from the lock. Nothing, if it has none, or if too little was measured to tell. */
  private async sinceLocked(compiled: Cut): Promise<readonly string[] | undefined> {
    const locked = await new LockFile(this.folder.path).read()
    const { cut, sights, unmeasured } = await this.judge(compiled)
    if (!locked || unmeasured.length > 0) return undefined
    return differences(locked, await stateOf(await this.lockedParts({ cut, sights })))
  }

  private async readiness({ cut, sights }: SurveyedCut): Promise<Readiness> {
    const soFar = [...(await this.folder.unvoicedShots(cut)), ...unapproved(cut)]
    const parts = await this.lockedParts({ cut, sights })
    const mute = silent(parts)
    if (mute.length > 0) return { problems: [...soFar, ...mute], occasion: null, written: new Map() }
    const file = new LockFile(this.folder.path)
    const locked = await file.read()
    const state = await stateOf(parts)
    const { problems: uncommitted, commit } = await commitOf({
      root: this.places.root,
      folders: [this.folder.path, ...this.project.packages.map(({ folder }) => folder)],
      files: Object.keys(state.files),
    })
    const problems = [...soFar, ...lockProblems(locked, state, this.folder.called), ...uncommitted]
    return {
      problems,
      occasion: locked && commit !== null ? { film: this.folder.id, commit, lock: await file.sha256() } : null,
      written: await writtenAt(this.places.root, Object.keys(state.files)),
    }
  }

  private async lockedParts({ cut, sights }: Pick<SurveyedCut, 'cut' | 'sights'>): Promise<LockedParts> {
    const { compositor, packages } = this.project
    const drawn = await this.catalogueOf(cut)
    const { catalogue } = await this.declaration()
    return {
      id: this.folder.id,
      root: this.places.root,
      film: await this.assemble(cut, sights, 'final', async (shot) => this.layers.undrawn(shot)),
      compositor: { id: compositor.id, session: this.compositor },
      commissions: Object.fromEntries(cut.shots.map((shot) => [shot.id, this.layers.commissions(shot, drawn)])),
      catalogue,
      packages,
      owners: this.project.owners,
    }
  }

  /** Opens a window in the compositor's own interactive preview. */
  async openWindow(film: FilmInProgress): Promise<PreviewWindow> {
    if (!this.compositor.preview) throw new Error(`${this.project.compositor.id} has no interactive preview`)
    return this.compositor.preview(film)
  }

  /** Single frames to look at, numbered within the whole film. They are no finals, and say why they could not be. */
  async stills(frames: readonly number[], quality: FilmQuality): Promise<string[]> {
    const surveyed = await this.survey()
    this.mustHave(frames, surveyed.cut)
    const { problems } = await this.readiness(surveyed).catch((error: Error) => ({ problems: [error.message] }))
    for (const problem of problems) console.log(`- only to look at: ${problem}`)
    const folder = await nextFolder(join(this.places.cacheFolder, 'stills', this.project.profile.id))
    return this.single(surveyed, quality, frames, (name, write) => this.deliver(name, write, { folder }))
  }

  private mustHave(frames: readonly number[], { durationInFrames }: Cut): void {
    const outside = frames.filter((frame) => !(Number.isInteger(frame) && frame >= 0 && frame < durationInFrames))
    refuse(
      `${this.folder.id} has frames 0 to ${durationInFrames - 1}`,
      outside.map((frame) => `there is no frame ${frame}`),
    )
  }

  private async single(
    surveyed: SurveyedCut,
    quality: FilmQuality,
    frames: readonly number[],
    deliver: (name: string, write: (file: string) => Promise<void>) => Promise<string>,
  ): Promise<string[]> {
    const film = await this.prepare(surveyed, quality, (shot) =>
      frames.map((frame) => frame - shot.startFrame).filter((frame) => frame >= 0 && frame < shot.durationInFrames),
    )
    const files: string[] = []
    for (const frame of frames) {
      files.push(await deliver(`${quality}-${plateName(frame)}`, (file) => film.still(file, frame)))
    }
    return files
  }

  /**
   * One still from the middle of each shot, into this folder, by shot. For looking only, like a storyboard: what the
   * checks find is said, and nothing is refused.
   */
  async pictures(quality: FilmQuality, folder: string): Promise<Map<string, Picture>> {
    const surveyed = await this.examine()
    for (const problem of surveyed.problems) console.log(`- ${problem}`)
    const { shots } = surveyed.cut
    const middles = shots.map(({ startFrame, durationInFrames }) => startFrame + Math.floor(durationInFrames / 2))
    const files = await this.single(surveyed, quality, middles, (name, write) => this.deliver(name, write, { folder }))
    return new Map(
      shots.map(({ id }, index) => {
        const problems = surveyed.problems.filter((problem) => problem.startsWith(`${id}: `))
        return [id, { file: files[index] ?? '', problems: problems.map((problem) => problem.slice(id.length + 2)) }]
      }),
    )
  }

  /** Saves a shot in its renderer's own format, to look around in. One file for each layer that is drawn. */
  async open(shotId: string): Promise<string[]> {
    const cut = await this.compile()
    const { shots } = cut
    const shot = shots.find(({ id }) => id === shotId)
    if (!shot) {
      const known = shots.map(({ id }) => id).join(', ')
      throw new Error(`${this.folder.id} has no shot "${shotId}"; it has ${known}`)
    }
    const files: string[] = []
    for (const { artist, drawing } of this.layers.commissions(shot, await this.catalogueOf(cut))) {
      if (!artist.work.session.save) throw new Error(`${artist.id} cannot save a shot to open`)
      files.push(await artist.work.session.save(drawing))
    }
    return files
  }

  async measure(quality: FilmQuality): Promise<Measurement[]> {
    const measured: Measurement[] = []
    for (const { name, shot, drawing, artist } of await this.everythingDrawn()) {
      if (!artist.work.session.measure) throw new Error(`${artist.id} cannot time its frames`)
      const middle = Math.floor(shot.durationInFrames / 2)
      const frames = Array.from({ length: FRAMES_TIMED }, (_, index) => middle + index)
      measured.push({ shot: name, quality, cost: await artist.work.session.measure(drawing, quality, frames) })
    }
    return measured
  }

  /** Draws the longest shot for many frames, to see whether a long render slows or swells. */
  async endure(quality: FilmQuality, frames: number): Promise<LongRun> {
    const [longest] = (await this.everythingDrawn()).sort(
      (one, other) => other.shot.durationInFrames - one.shot.durationInFrames,
    )
    if (!longest) throw new Error(`${this.folder.id} has nothing to draw`)
    const { name, drawing, artist } = longest
    if (!artist.work.session.endure) throw new Error(`${artist.id} cannot time a long render`)
    return { shot: name, quality, endurance: await artist.work.session.endure(drawing, quality, frames) }
  }

  /** Every layer that has to be drawn. It goes by its shot's name, and by its own too where that is not enough. */
  async everythingDrawn(): Promise<(Commission & { readonly name: string; readonly shot: CutShot })[]> {
    const cut = await this.compile()
    const catalogue = await this.catalogueOf(cut)
    return cut.shots.flatMap((shot) => {
      const commissions = this.layers.commissions(shot, catalogue)
      return commissions.map((commission) => ({
        ...commission,
        name: commissions.length > 1 ? `${shot.id}/${commission.layer.name}` : shot.id,
        shot,
      }))
    })
  }

  private async examine(isCalibrated = false): Promise<SurveyedCut> {
    const cut = await this.compile()
    const catalogue = await this.catalogueOf(cut)
    const problems = await this.projectReviews(cut, catalogue)
    problems.push(...(await this.claims(cut, catalogue, { isKeptEnough: false })).problems)
    for (const note of unapproved(cut)) console.log(`- ${note}`)
    const surveyed = await concurrently(cut.shots, SURVEYS_AT_ONCE, async (shot) => ({
      shot,
      ...(await this.layers.survey(shot, catalogue, { isCalibrated })),
    }))
    for (const { shot, sight, surveys } of surveyed) {
      const review = this.reviewShot(shot, sight)
      problems.push(...review.problems)
      for (const note of review.notes) console.log(`- ${note}`)
      for (const { calibration = [] } of surveys) {
        for (const { frame, part, rays, pixels } of calibration) {
          console.log(`- ${shot.id} ${frame} ${part}: rays ${rays}, pixels ${pixels}`)
        }
      }
    }
    const sights = Object.fromEntries(surveyed.map(({ shot, sight }) => [shot.id, sight]))
    return { cut, sights, surveys: surveyed.flatMap(({ surveys }) => surveys), problems }
  }

  /** Compiles once, and again if anything follows something whose places had to be measured first. */
  private async compileWith(measure: MeasurePlaces, objection?: string): Promise<Cut> {
    const { production, words, catalogue, missing, loaded, files } = await this.declaration()
    const speech = await this.folder.speech(production, words, this.style.speech)
    const loadedAfresh = await gather(usedIn(production, catalogue), this.project.library.afresh())
    const compiler = new ProductionCompiler(catalogue, this.style, loaded, loadedAfresh)
    const compile = async (places: Record<string, MeasuredPlaces>) => {
      const { cut, problems } = compiler.attempt(production, words, { speech, files, places })
      const unmet = cut.shots.flatMap((shot) => [
        ...this.layers.mismatches(shot, catalogue),
        ...this.layers.lacks(shot, catalogue),
        ...this.meaningless(shot),
      ])
      const objections = [...this.artists.map(({ work }) => work.objection), this.composing.objection, objection]
      const all = [...objections.flatMap((each) => each ?? []), ...missing, ...problems, ...unmet]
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

  /** Meanings that nobody explains, so that nothing could be held to them. */
  private meaningless({ id, layers }: CutShot): string[] {
    return layers.flatMap(({ content }) =>
      (content.uses ?? []).flatMap(({ fits }) =>
        fits === undefined || lookUp(this.project.meanings, fits)
          ? []
          : [`${id}: no pack of this film or its profile says what "${fits}" means`],
      ),
    )
  }

  private claims({ shots }: Cut, catalogue: Catalogue, how: MeasureOptions): Promise<Claims> {
    return this.layers.claims(shots, catalogue, this.project.meanings, how)
  }

  /** What the film says, and everything it names, read and loaded. */
  private async declaration(): Promise<Declaration> {
    const [production, words] = await Promise.all([this.folder.production(), this.folder.words(this.project.language)])
    const { shots } = production
    const { library, profile } = this.project
    const kinds = await gather({ actions: [], layers: layersIn(shots), curves: [] }, library)
    const { catalogue, missing } = await this.resources.load(resourcesNeeded(shots, kinds, profile.bindings ?? {}))
    const loaded = await gather(usedIn(production, catalogue), library)
    return { production, words, catalogue, missing, loaded, files: await this.folder.files(filesNeeded(shots, loaded)) }
  }

  private async projectReviews(cut: Cut, catalogue: Catalogue): Promise<string[]> {
    const subject = { cut, catalogue, projectPath: this.folder.path }
    return (await Promise.all(this.project.reviews.map((review) => review.examine(subject)))).flat()
  }

  /** Tells an editor which names exist in this project. */
  async writeSchema(): Promise<void> {
    const declaration = await this.declaration()
    const { library, vocabulary } = this.project
    const { style } = this
    const resourceIds = await this.resources.ids()
    const schema = productionSchemaFor({ ...declaration, style, library, vocabulary, resourceIds })
    const { cacheFolder } = this.places
    await mkdir(cacheFolder, { recursive: true })
    const draft = join(cacheFolder, `${randomUUID()}.json`)
    await writeFile(draft, JSON.stringify(schema))
    await rename(draft, join(cacheFolder, 'production.schema.json'))
  }

  /** Holds a cut to the project's standards, and to clarity wherever it was measured. */
  private async judge(cut: Cut): Promise<JudgedCut> {
    const catalogue = await this.catalogueOf(cut)
    const claims = await this.claims(cut, catalogue, { isKeptEnough: true })
    const problems = [...(await this.projectReviews(cut, catalogue)), ...claims.problems]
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
    notes.push(...unapproved(cut))
    return { cut, sights, unmeasured, unproven: claims.unmeasured, problems, notes }
  }

  private reviewShot(shot: CutShot, sight: Sight): Pick<JudgedCut, 'problems' | 'notes'> {
    const { problems, notes } = new SurveyReview(this.style).examine(shot, sight)
    return { problems: problems.map(({ check, text }) => `${text} [${check}]`), notes }
  }

  private async prepare(
    { cut, sights }: SurveyedCut,
    quality: Quality,
    framesOf: (shot: CutShot) => readonly number[],
  ): Promise<PreparedFilm> {
    const catalogue = await this.catalogueOf(cut)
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
      style: filmStyleOf(style),
      players: this.project.players,
      projectPath: folder.path,
    }
  }

  /** Written elsewhere on the same disk first, so that a finished file is never replaced by half of one. */
  private async deliver(
    name: string,
    write: (file: string) => Promise<void>,
    { folder = this.places.outputFolder, occasion, isUnchanged }: Delivery = {},
  ): Promise<string> {
    this.drafts ??= WorkFolder.create(join(this.places.outputFolder, '.unfinished'))
    const draft = join(await (await this.drafts).folder('delivery'), name)
    const file = join(folder, name)
    await write(draft)
    await isUnchanged?.()
    const receipt = occasion && (await receiptOf(draft, name, occasion))
    // Never beside a picture that it is not about.
    await rm(receiptBeside(file), { force: true })
    await rename(draft, file)
    if (receipt) await writeWhole(receiptBeside(file), receipt)
    return file
  }
}

interface Delivery {
  /** Instead of the film's own. */
  readonly folder?: string
  /** For a final, what its receipt says. */
  readonly occasion?: Occasion
  /** Throws if what it was made from is no longer what was locked. Asked last, before anybody can see it. */
  readonly isUnchanged?: () => Promise<void>
}

/**
 * When each of our files was last written, and which file it is. Not when anything about it changed, because serving
 * a picture links it, and a link is a change.
 */
async function writtenAt(root: string, files: readonly string[]): Promise<Map<string, string>> {
  const times = files.filter(isOurs).map(async (file) => {
    const { mtimeNs, ino, size } = await stat(resolve(root, file), { bigint: true })
    return [file, `${mtimeNs} ${ino} ${size}`] as const
  })
  return new Map(await Promise.all(times))
}

/** A new one each time, so that one set of stills can be compared with the next. */
async function nextFolder(parent: string): Promise<string> {
  await mkdir(parent, { recursive: true })
  const numbers = (await readdir(parent)).map(Number).filter((number) => Number.isInteger(number))
  const folder = join(parent, String(Math.max(0, ...numbers) + 1))
  await mkdir(folder)
  return folder
}

function lockProblems(locked: FilmLock | undefined, state: FilmState, id: string): string[] {
  if (!locked) return [`it was never locked; run wf lock ${id}`]
  return differences(locked, state).map((what) => `not as it was locked: ${what}`)
}

/** Shared defaults that a film leans on before the owner has seen them. */
function unapproved({ assumed }: Cut): string[] {
  const whats = assumed.filter(({ approved }) => approved === null).map(({ what }) => what)
  return [...new Set(whats)].map((what) => `${what} is a default that nobody approved; state it, or ask the owner`)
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

function layersIn(shots: Production['shots']): string[] {
  return shots.flatMap(({ layers }) => layers.map(({ kind }) => kind))
}

/** Every name that a film could need loaded, with the curves that its resources have for films that say nothing. */
function usedIn({ shots }: Production, { all }: Catalogue) {
  const controls = all.flatMap(({ definition }) =>
    'from' in definition ? [] : Object.values(definition.controls ?? {}),
  )
  return {
    actions: shots.flatMap(({ beats }) => beats.flatMap(({ actions }) => actions)),
    layers: layersIn(shots),
    curves: controls.flatMap((control) => control.default?.curve ?? []),
  }
}

function allFrames(count: number): number[] {
  return Array.from({ length: count }, (_, frame) => frame)
}

function refuse(why: string, problems: readonly string[]): void {
  if (problems.length > 0) throw new Error(`${why}:\n  ${problems.join('\n  ')}`)
}
