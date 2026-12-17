import type { Captions } from './captions'
import type { Shot } from './production'
import type { Edges, Rectangle } from './rectangle'
import type { Assumption } from './shared-default'

/** Something that starts on a frame and takes a while. */
export interface Moment {
  readonly frame: number
  readonly length: number
}

/** One number for every keyed frame. */
export type Track = readonly number[]

/** Something the viewer looks at, or that is mostly in view, from a frame on. */
export interface Focus extends Moment {
  readonly on: string
}

/**
 * How pictures reach the compositor. The engine knows no list of these: each names the player that shows it, which
 * comes with the compositor, or with the kind of layer that invented it.
 */
export interface Source {
  readonly player: string
  /** What the player may load: its own name for each file, and where that file is. */
  readonly files: Readonly<Record<string, string>>
  /** Whether nobody ever writes over these files, as in a cache. Others are copied before they are used. */
  readonly isKept: boolean
  /** Anything else the player needs. It must survive being written as JSON. */
  readonly data: unknown
}

/** Where a layer shows, within its area. */
export type Mask =
  | { readonly shape: 'ellipse' }
  | { readonly shape: 'rounded'; readonly cornerPx: number }
  /** Shows where this picture is solid. */
  | { readonly picture: string }

/** Parts of a layer that are known without looking: where each is on every frame, in the layer's own pixels. */
export type KnownParts = Readonly<Record<string, readonly (Edges | null)[]>>

/** A resource that is drawn, and what was chosen for it. */
export interface ResourceUse {
  /** Of the shape itself. What it is dressed as shows only in its options and surfaces. */
  readonly id: string
  readonly options: Readonly<Record<string, string>>
  /** What each of its surfaces is for in this look. */
  readonly surfaces: Readonly<Record<string, string>>
  /** What the film takes it to mean. */
  readonly fits?: string
}

/** What a kind of layer makes of itself once everything is told. */
export interface LayerContent {
  /** For a renderer that draws this kind. Null when there is nothing to draw. */
  readonly plan: unknown
  /** Null until a renderer has drawn it. */
  readonly source: Source | null
  /** Where it may hide what is below it, in its own pixels. Without it, all of its area. */
  readonly covers?: Rectangle
  /** What the viewer is told to look at here, one after another. */
  readonly subjects?: readonly Focus[]
  /** What fills the view, one after another. */
  readonly views?: readonly Focus[]
  readonly parts?: KnownParts
  /** The resources in it, for whoever draws them. */
  readonly uses?: readonly ResourceUse[]
}

/** One picture among others, with all that happens to it. */
export interface LayerPlan {
  readonly name: string
  readonly kind: string
  /** The renderer the film wants for it, where several could. */
  readonly renderer: string | null
  /** In whole pixels of the film's picture. */
  readonly area: Rectangle
  readonly mask: Mask | null
  /** For every frame a viewer sees, from 0 to 1. */
  readonly opacity: Track
  readonly content: LayerContent
}

/** Words tied to a thing, as a verb asks for them. */
export interface LabelRequest {
  readonly target: string
  readonly text: string
  readonly side: 'left' | 'right' | 'above' | 'below'
  readonly startFrame: number
  readonly endFrame: number
}

export interface PlacedLabel extends LabelRequest {
  /** The layer that has its target. */
  readonly layer: string
}

/** Words on their own. */
export interface PlacedTitle {
  readonly text: string
  readonly place: 'top' | 'middle' | 'bottom'
  readonly startFrame: number
  readonly endFrame: number
}

/** What is said in a shot, and from which of its frames. */
export interface Speech {
  readonly text: string
  /** Relative to the project's folder; null when nobody has recorded it. */
  readonly audioFile: string | null
  readonly startFrame: number
}

/** Parts a verb asked for the place of, from how early a frame. Until they are measured, the shot is a guess. */
export interface WantedPlaces {
  /** Parts, such as `gate.lamp`. `gate.lamp from owl` is the same place, as seen from where `owl` was put. */
  readonly targets: readonly string[]
  readonly firstKey: number
}

export interface CutShot {
  readonly id: string
  readonly startFrame: number
  readonly durationInFrames: number
  readonly fps: number
  /** From back to front. None at all is a title card. */
  readonly layers: readonly LayerPlan[]
  /** By layer. */
  readonly wanted: Readonly<Record<string, WantedPlaces>>
  readonly labels: readonly PlacedLabel[]
  readonly titles: readonly PlacedTitle[]
  /** Null when nobody speaks. */
  readonly speech: Speech | null
  readonly captions: Captions | null
  readonly allow: NonNullable<Shot['allow']>
  /** When something in the shot is changing. */
  readonly activity: readonly Moment[]
}

export interface Cut {
  readonly id: string
  readonly fps: number
  readonly durationInFrames: number
  readonly shots: readonly CutShot[]
  /** Shared defaults it leans on, because it does not say. */
  readonly assumed: readonly Assumption[]
}

/** What the player `frames` may be told: the file for every frame, or null where there is none. Otherwise each has its own. */
export interface FramesShown {
  readonly shown: readonly (string | null)[]
}

/** The file name every renderer gives a frame, and every compositor looks for. */
export function plateName(frame: number): string {
  return `${String(frame).padStart(4, '0')}.png`
}
