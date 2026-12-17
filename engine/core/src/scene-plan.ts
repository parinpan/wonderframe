import type { Driver } from './catalogue'
import type { SceneSpeechData } from './narration-track'
import type { Shot } from './production'
import type { Rectangle } from './rectangle'

/** Something that starts on a frame and takes a while. */
export interface Moment {
  readonly frame: number
  readonly length: number
}

export interface DriverMove extends Moment {
  readonly from: number
  readonly to: number
  readonly ease: Driver['ease']
}

export interface DriverTrack {
  readonly start: number
  readonly moves: readonly DriverMove[]
}

export interface AttentionMoment extends Moment {
  readonly on: string
}

export interface CameraMove extends Moment {
  readonly on: string
  readonly framing: string
}

export interface ResolvedPart {
  readonly id: string
  readonly version: string
  readonly module: string
  readonly options: Readonly<Record<string, string>>
}

/** All a renderer needs to play a shot. Whatever is in here is in the shot's cache key. */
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
  readonly drivers: Readonly<Record<string, Readonly<Record<string, DriverTrack>>>>
  readonly camera: readonly CameraMove[]
  readonly attention: readonly AttentionMoment[]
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

export interface CutShot {
  readonly startFrame: number
  readonly scene: ScenePlan
  readonly labels: readonly PlacedLabel[]
  /** Null when nobody speaks. */
  readonly speech: SceneSpeechData | null
  readonly speechFrame: number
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
