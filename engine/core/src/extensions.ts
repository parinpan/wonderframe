import type { Captions } from './captions'
import type { Cut, LayerPlan, ResourceUse, Source, Speech } from './cut'
import type { LabelBox, TitleBox } from './labels'
import type { Inspection, Level } from './meaning'
import type { MeasuredPlaces } from './places'
import type { Profile } from './profile'
import type { Catalogue, Resource, Shaped } from './resource'
import type { FilmStyle } from './style'
import type { Survey } from './survey'

/*
 * What the engine asks of everything replaceable. An extension meets one of these contracts; a project chooses it.
 * The engine never names one, and has no default.
 */

/** Whoever has resources: a pack, a profile or a film. They are in `resources`, in its folder. */
export interface ResourceOwner {
  readonly name: string
  /** Absolute. */
  readonly folder: string
}

/** A resource, and the form of it that a renderer reads best. */
export interface Asset {
  readonly resource: Resource<Shaped>
  readonly form: string
}

/** What every extension is told when a project starts it. */
export interface ExtensionContext {
  /** The repository, so that cache keys do not depend on where it is checked out. */
  readonly root: string
  /** This project's own folder for things that can be made again. */
  readonly cacheFolder: string
  readonly profile: Profile
  /** What the profile says of an extension may name files, such as `./skin.tsx`. They are in here. */
  readonly profileFolder: string
}

/** `board` is for staging, `draft` for motion, `final` for delivery. What each costs is the renderer's business. */
export type Quality = 'board' | 'draft' | 'final'

/** Seconds and gigabytes. Renderers may add phases of their own. */
export interface FrameCost {
  readonly frame: number
  readonly peakMemoryGb: number
  readonly [phase: string]: number
}

/** What a long render does to speed and memory. */
export interface Endurance {
  readonly frames: number
  /** Seconds, on average. */
  readonly frame: number
  /** The first frames drawn again at the end, against their first time. 1 is no slower. */
  readonly slowdown: number
  /** Gigabytes held after some frames: frame count, then memory. */
  readonly memoryGb: readonly (readonly [number, number])[]
}

export interface RenderContext extends ExtensionContext {
  /** Everyone whose resources this film may use. */
  readonly owners: readonly ResourceOwner[]
}

/**
 * All that a result is made from besides what it was asked for. The same things give the same answer on any computer, so
 * that a film can be held to it.
 */
export interface MadeFrom {
  /** What else it goes by, as plain data, such as its part of the look and how carefully it draws. */
  readonly told: unknown
  /** The SHA-256 of every file that could change it, by its path from the repository. One outside keeps its whole path. */
  readonly files: Readonly<Record<string, string>>
  /** The exact version of every program and package it uses. */
  readonly tools: Readonly<Record<string, string>>
}

/** One layer for a renderer to draw. `plan` is whatever its kind makes, and every value in it is worked out. */
export interface Drawing {
  readonly kind: string
  readonly plan: unknown
  /** Every resource that the plan names, by id. */
  readonly assets: Readonly<Record<string, Asset>>
}

/** Draws layers that cannot draw themselves. */
export interface Renderer {
  readonly id: string
  /** The kinds of layer it draws. */
  readonly draws: readonly string[]
  /** The forms of resource it can build, best first. */
  readonly reads: readonly string[]
  /** The player that shows what it makes. */
  readonly player: string
  start(context: RenderContext): RenderSession
}

/**
 * How near a picture from before is to what a frame should show: exactly that, another moment of the same shot, the
 * shot as it was before something changed, or nothing at all. A guess follows something that nobody has measured yet.
 */
export type Standing = 'right' | 'nearby' | 'old' | 'none' | 'guess'

export interface KeptPictures {
  /** Each file's name belongs to its contents, so a picture that changed has another name. */
  readonly source: Source
  /** For every frame of the shot. */
  readonly standing: readonly Standing[]
}

/** What a renderer made before. Asking starts nothing. */
export interface KeptWork {
  survey(drawing: Drawing): Promise<Survey | undefined>
  places(drawing: Drawing, targets: readonly string[]): Promise<MeasuredPlaces | undefined>
  /** The best picture there is for each of this many frames. */
  pictures(drawing: Drawing, frames: number): Promise<KeptPictures>
  /** Optional: what was found when this resource was built by itself. Without it, checks cannot hold it to its claims. */
  inspect?(asset: Asset, use: ResourceUse, level: Level): Promise<Inspection | undefined>
}

export interface SurveyOptions {
  readonly isCalibrated: boolean
  /** Nobody wants to know any more. */
  readonly stop?: AbortSignal
}

export interface RenderSession {
  /** Optional: what a layer asks for that this film's look does not have, in plain words. Starts nothing. */
  lacks?(drawing: Drawing): readonly string[]
  /** Measures what would be seen, without rendering. Names are the film's own, and pixels are the layer's. */
  survey(drawing: Drawing, options: SurveyOptions): Promise<Survey>
  /**
   * Optional: builds one resource by itself, compares it with its definition, and measures how high it is on a grid over
   * this place. Needed only where something is asked for by what it means.
   */
  inspect?(asset: Asset, use: ResourceUse, level: Level, stop?: AbortSignal): Promise<Inspection>
  /** Optional: where the middle of each of these parts is, for every key of the layer. Needed only to follow something. */
  places?(drawing: Drawing, targets: readonly string[], stop?: AbortSignal): Promise<MeasuredPlaces>
  /** Optional: without it, checks cannot know what was measured, and a preview shows a shot only once all of it is drawn. */
  readonly kept?: KeptWork
  /** Makes whichever of these frames are missing. When it is told to stop, what it finished stays. */
  draw(drawing: Drawing, quality: Quality, frames: readonly number[], stop?: AbortSignal): Promise<Source>
  /** Optional: without it, nobody could tell whether a final is still the film that was locked, so none is made. */
  madeFrom?(drawing: Drawing, quality: Quality): Promise<MadeFrom>
  /** Optional: what a frame costs. */
  measure?(drawing: Drawing, quality: Quality, frames: readonly number[]): Promise<FrameCost>
  /** Optional: draws this many frames without stopping, and says whether it slowed or swelled. */
  endure?(drawing: Drawing, quality: Quality, frames: number): Promise<Endurance>
  /** Optional: saves the layer in the renderer's own format and returns the file. */
  save?(drawing: Drawing): Promise<string>
}

/** A layer with its pictures. */
export interface DrawnLayer extends Pick<LayerPlan, 'name' | 'area' | 'mask' | 'opacity'> {
  readonly source: Source
  /** For every frame, and only in a preview. A finished film has nothing to admit. */
  readonly standing?: readonly Standing[]
}

export interface FilmShot {
  readonly id: string
  readonly startFrame: number
  readonly durationInFrames: number
  /** From back to front. Words go over all of them. */
  readonly layers: readonly DrawnLayer[]
  readonly labels: readonly LabelBox[]
  readonly titles: readonly TitleBox[]
  readonly captions: Captions | null
  readonly speech: Speech | null
}

/** Everything a compositor needs to finish a film. */
export interface FilmIngredients {
  /** Unique within the project. */
  readonly name: string
  readonly durationInFrames: number
  readonly shots: readonly FilmShot[]
  readonly style: FilmStyle
  /** Files that play sources the compositor does not know itself, by the name of the player. */
  readonly players: Readonly<Record<string, string>>
  /** Audio paths are relative to here. */
  readonly projectPath: string
}

/** A film that is still being made. */
export interface FilmInProgress extends FilmIngredients {
  /** What a person should know about it, in plain words. */
  readonly problems: readonly string[]
}

/** Puts layers, words and sound together. */
export interface Compositor {
  readonly id: string
  /** The players it brings. Others come with the kinds of layer that need them. */
  readonly plays: readonly string[]
  start(context: ExtensionContext): CompositorSession
}

export interface CompositorSession {
  /** Frames of a shot of this length that a storyboard shows. */
  boardFrames(durationInFrames: number): readonly number[]
  prepare(ingredients: FilmIngredients): Promise<PreparedFilm>
  /** Optional, as for a renderer. Reads every file again, so that an edit since the last time is seen. */
  madeFrom?(ingredients: FilmIngredients): Promise<MadeFrom>
  /** Optional: opens a window in which a film in progress plays. */
  preview?(film: FilmInProgress): Promise<PreviewWindow>
}

export interface PreviewWindow {
  /** Shows how the film is now, while it goes on playing. Never called again before it has finished. */
  show(film: FilmInProgress): Promise<void>
  /** Leaves the film as it was last shown, and changes only what is said about it. Reads nothing of the project. */
  tell(problems: readonly string[]): Promise<void>
  /** Resolves when the person closes it. */
  readonly closed: Promise<void>
}

export interface PreparedFilm {
  video(file: string): Promise<void>
  still(file: string, frame: number): Promise<void>
  storyboard(file: string): Promise<void>
}

export interface SpeechRequest {
  readonly text: string
  /** Neighbouring narration, so separately made takes sound like one read. */
  readonly previousText: string
  readonly nextText: string
}

export interface SpokenAudio {
  readonly audio: Uint8Array
  /** Such as `mp3`. */
  readonly fileType: string
  readonly characterStartSeconds: readonly number[]
  readonly characterEndSeconds: readonly number[]
}

/** Speaks a script. The profile says how the voice should sound. */
export interface Narrator {
  readonly id: string
  start(context: ExtensionContext): NarratorSession
}

export interface NarratorSession {
  /** Written beside each take, to say who spoke it. */
  readonly id: string
  /** Everything besides the request that changes the result, so an unchanged take is never bought twice. */
  readonly fingerprint: string
  speak(request: SpeechRequest, signal: AbortSignal): Promise<SpokenAudio>
}

export interface ReviewSubject {
  readonly cut: Cut
  readonly catalogue: Catalogue
  readonly projectPath: string
}

/** A standard a project holds itself to, beyond being clear to look at. Returns what is wrong, in plain words. */
export interface Review {
  readonly id: string
  examine(subject: ReviewSubject): Promise<string[]>
}
