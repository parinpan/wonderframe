import type { Captions } from './captions'
import type { Catalogue, Resource } from './catalogue'
import type { Cut, LayerPlan, Source, Speech } from './cut'
import type { LabelBox, TitleBox } from './labels'
import type { MeasuredPlaces } from './places'
import type { Profile } from './profile'
import type { Style } from './style'
import type { Survey } from './survey'

/*
 * What the engine asks of everything replaceable. An extension meets one of these contracts; a project chooses it.
 * The engine never names one, and has no default.
 */

/** A folder of reusable resources. `id` is also the name its sources are imported by. */
export interface AssetPack {
  readonly id: string
  /** Absolute. Subfolders hold the sources; generated files sit beside them. */
  readonly path: string
}

/** What every extension is told when a project starts it. */
export interface ExtensionContext {
  /** The repository, so that cache keys do not depend on where it is checked out. */
  readonly root: string
  /** This project's own folder for things that can be made again. */
  readonly cacheFolder: string
  readonly profile: Profile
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
  readonly assets: readonly AssetPack[]
}

/** One layer for a renderer to draw. `plan` is whatever its kind makes, and every value in it is worked out. */
export interface Drawing {
  readonly kind: string
  readonly plan: unknown
}

/** Draws layers that cannot draw themselves. */
export interface Renderer {
  readonly id: string
  /** The kinds of layer it draws. */
  readonly draws: readonly string[]
  /** The player that shows what it makes. */
  readonly player: string
  start(context: RenderContext): RenderSession
}

export interface KeptMeasurements {
  survey(drawing: Drawing, catalogue: Catalogue): Promise<Survey | undefined>
  places(drawing: Drawing, catalogue: Catalogue, targets: readonly string[]): Promise<MeasuredPlaces | undefined>
}

export interface RenderSession {
  /** Reads what a pack's resources promise. */
  describe(pack: AssetPack): Promise<Resource[]>
  /** Measures what would be seen, without rendering. Names are the film's own, and pixels are the layer's. */
  survey(drawing: Drawing, catalogue: Catalogue, options: { readonly isCalibrated: boolean }): Promise<Survey>
  /** Optional: where the middle of each of these parts is, for every key of the layer. Needed only to follow something. */
  places?(drawing: Drawing, catalogue: Catalogue, targets: readonly string[]): Promise<MeasuredPlaces>
  /** Optional: what it measured before for exactly this, without starting anything. */
  readonly kept?: KeptMeasurements
  /** Makes whichever of these frames are missing. */
  draw(drawing: Drawing, catalogue: Catalogue, quality: Quality, frames: readonly number[]): Promise<Source>
  /** Optional: what a frame costs. */
  measure?(drawing: Drawing, quality: Quality, frames: readonly number[]): Promise<FrameCost>
  /** Optional: draws this many frames without stopping, and says whether it slowed or swelled. */
  endure?(drawing: Drawing, quality: Quality, frames: number): Promise<Endurance>
  /** Optional: saves the layer in the renderer's own format and returns the file. */
  save?(drawing: Drawing, catalogue: Catalogue): Promise<string>
}

/** A layer with its pictures. */
export interface DrawnLayer extends Pick<LayerPlan, 'name' | 'area' | 'mask' | 'opacity'> {
  readonly source: Source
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
  readonly style: Style
  /** Files that play sources the compositor does not know itself, by the name of the player. */
  readonly players: Readonly<Record<string, string>>
  /** Audio paths are relative to here. */
  readonly projectPath: string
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
}

export interface PreparedFilm {
  video(file: string): Promise<void>
  still(file: string, frame: number): Promise<void>
  storyboard(file: string): Promise<void>
  /** Optional: opens an interactive preview, and resolves when it is closed. */
  preview?(): Promise<void>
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
