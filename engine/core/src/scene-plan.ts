import type { Captions } from './captions'
import type { Shot } from './production'
import type { Rectangle } from './rectangle'

/** Something that starts on a frame and takes a while. */
export interface Moment {
  readonly frame: number
  readonly length: number
}

/** One number for every keyed frame. */
export type Track = readonly number[]

export interface AttentionMoment extends Moment {
  readonly on: string
}

export interface CameraMove extends Moment {
  readonly on: string
  readonly framing: string
}

/** Something travelling, and the share of the way it has got on each keyed frame. */
export type Travelling<M extends Moment> = M & { readonly progress: Track }

export interface ResolvedPart {
  readonly id: string
  readonly version: string
  readonly module: string
  readonly options: Readonly<Record<string, string>>
}

/** All a renderer needs to play a shot. Every value is worked out, so a renderer has no timing of its own. Whatever is in here is in the shot's cache key. */
export interface ScenePlan {
  readonly id: string
  readonly fps: number
  readonly durationInFrames: number
  readonly size: { readonly width: number; readonly height: number }
  readonly pictureArea: Rectangle
  readonly set: ResolvedPart
  readonly cast: Readonly<Record<string, ResolvedPart>>
  /** The anchor the room is lit for, so light stays put when the camera moves in. */
  readonly stageFor: string
  /** The frame that the first value of every track is for. */
  readonly firstKey: number
  /** By cast member, then control. */
  readonly controls: Readonly<Record<string, Readonly<Record<string, Track>>>>
  /** How the camera moves around whatever view it has: only those that something moves. See `camera-controls.ts`. */
  readonly around: Readonly<Record<string, Track>>
  /** The shot opens on the first. Each later one starts from wherever the ones before it have got to. */
  readonly camera: readonly Travelling<CameraMove>[]
  /** The same, for the viewer's eye. */
  readonly attention: readonly Travelling<AttentionMoment>[]
  /** The share of the shot that has passed. */
  readonly elapsed: Track
  /** Anchors the survey must measure. */
  readonly watch: readonly string[]
}

export interface PlacedLabel {
  readonly target: string
  readonly text: string
  readonly side: 'left' | 'right' | 'above' | 'below'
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
  readonly targets: readonly string[]
  readonly firstKey: number
}

export interface CutShot {
  readonly startFrame: number
  readonly scene: ScenePlan
  readonly wanted: WantedPlaces | null
  readonly labels: readonly PlacedLabel[]
  /** Null when nobody speaks. */
  readonly speech: Speech | null
  readonly captions: Captions | null
  readonly allow: NonNullable<Shot['allow']>
  /** When something in the scene is changing. */
  readonly activity: readonly Moment[]
}

export interface Cut {
  readonly id: string
  readonly fps: number
  readonly durationInFrames: number
  readonly shots: readonly CutShot[]
}

/** The file name every renderer gives a frame, and every compositor looks for. */
export function plateName(frame: number): string {
  return `${String(frame).padStart(4, '0')}.png`
}
