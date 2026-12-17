import type { CutShot, Drawing, Focus, Rectangle, ResourceUse, Stand, Track } from '@wonderframe/core'

/** What this kind of layer is called, and what a renderer says it draws. */
export const STAGE = 'stage'

/** How a profile looks at a subject. */
export interface Framing {
  /** Degrees to its right, and above it. */
  readonly around: number
  readonly above: number
  /** In millimetres, on a picture 36 tall. */
  readonly focal: number
  readonly fstop: number
  /** The share of the picture area that the subject takes. */
  readonly fill: number
}

export interface CameraMove extends Focus {
  readonly framing: Framing
}

/** Something travelling, and the share of the way it has got on each keyed frame. */
export type Travelling<M extends Focus> = M & { readonly progress: Track }

/** One shape to build. What the film called it, or asked for it by, changes no picture, so it is not in here. */
export interface ResolvedPart extends Omit<ResourceUse, 'fits'> {
  /** What it stands on and moves with. Null when it stands where it was made, and `on` is null when only its place is told. */
  readonly stand: (Omit<Stand, 'on'> & { readonly on: string | null }) | null
}

/** All a renderer needs to play a stage. Every value is worked out, so a renderer has no timing of its own. Whatever is in here is in its cache key. */
export interface StagePlan {
  /** Unique in the film, and fit for a file name. */
  readonly id: string
  /** What the film calls it. The set's own parts go by this name. */
  readonly name: string
  readonly fps: number
  readonly durationInFrames: number
  readonly size: { readonly width: number; readonly height: number }
  readonly pictureArea: Rectangle
  /**
   * Every shape on the stage, by its path: the set by the name of the stage, then the cast, each followed by what it
   * contains. A shape knows nothing of what it stands on.
   */
  readonly cast: Readonly<Record<string, ResolvedPart>>
  /** The name of the light, if there is any. */
  readonly light: string | null
  /** How strong each of its lamps is that a film can move, as a share of its usual strength. */
  readonly lamps: Readonly<Record<string, Track>>
  /** The part it is lit for, so light stays put when the camera moves in. */
  readonly lightFor: string
  /** The name of whatever draws the eye to what matters now, such as a lamp. */
  readonly guide: string | null
  /** How much closer the camera creeps from the first frame to the last, as a share of the distance. */
  readonly creep: number
  /** The frame that the first value of every track is for. */
  readonly firstKey: number
  /** By the path of a shape, then control. */
  readonly controls: Readonly<Record<string, Readonly<Record<string, Track>>>>
  /** How the camera moves around whatever view it has: only those that something moves. See `camera.ts`. */
  readonly around: Readonly<Record<string, Track>>
  /** It opens on the first. Each later one starts from wherever the ones before it have got to. */
  readonly camera: readonly Travelling<CameraMove>[]
  /** The same, for the viewer's eye. */
  readonly attention: readonly Travelling<Focus>[]
  /** The share of the shot that has passed. */
  readonly elapsed: Track
  /** Parts the survey must measure. */
  readonly watch: readonly string[]
}

/** For renderers that draw stages. */
export function stagePlanOf({ kind, plan }: Pick<Drawing, 'kind' | 'plan'>): StagePlan {
  if (kind !== STAGE) throw new Error(`this renderer draws a ${STAGE}, and was given a ${kind}`)
  // Made by `layers/stage.ts` in the same command, so it is what it says.
  return plan as StagePlan
}

/** For reviews that look at what happens on them. */
export function stagesIn({ layers }: CutShot): StagePlan[] {
  return layers.filter(({ kind }) => kind === STAGE).map(({ kind, content: { plan } }) => stagePlanOf({ kind, plan }))
}
