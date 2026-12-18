import type { z } from 'zod'
import type { Control } from './control-tracks'
import type { LayerContent, Moment, Track } from './cut'
import type { KeyedFrames } from './keyed-frames'
import type { Report } from './moment-track'
import type { Rectangle } from './rectangle'
import type { Catalogue } from './resource'
import type { Assume } from './shared-default'
import type { Style } from './style'

/*
 * How anyone adds a kind of picture. The engine knows none by name. Its own two, a 3D stage and a still picture, are in
 * `engine/standard`, and come in through the same door as everyone else's.
 */

/** A file of the film's own, already read, because working out a shot never touches a disk. */
export interface GivenFile {
  readonly path: string
  readonly bytes: Uint8Array
}

/** Where one layer is opened. */
export interface LayerSetting {
  /** What the film calls the layer. Its own parts and controls go by `<name>.<part>`. */
  readonly name: string
  /** Unique in the film, and fit for a file name. */
  readonly id: string
  /** Of the layer's own area, in pixels. */
  readonly size: Pick<Rectangle, 'width' | 'height'>
  readonly style: Style
  readonly catalogue: Catalogue
  /** One of the files that `files` named. A missing one has been reported. */
  file(path: string): GivenFile | undefined
  readonly report: Report
  /** Says that a film leans on a shared default. */
  readonly assume: Assume
}

/** With what the film's profile says about such layers. */
export interface LayerSettingWith<Look> extends LayerSetting {
  readonly look: Look
}

/** All that is known once every beat has been told. */
export interface LayerEnding {
  readonly frames: KeyedFrames
  readonly durationInFrames: number
  /** The part of the layer that captions and labels leave free, in its own pixels. Asking where there is none is an error. */
  clear(): Rectangle
  /** Its parts that labels point at. */
  readonly labelled: readonly string[]
  track(control: string): Track
  isMoved(control: string): boolean
}

export interface OpenLayer {
  /** What beats may move. Each target starts with the layer's name, or with one of its members'. */
  readonly controls: readonly Control[]
  /** Whoever has a name of their own, such as a cast. Names are unique in a shot. */
  readonly members: readonly string[]
  /** For a member that stands on another, and so moves with it: that one, what it stands on in turn, and so on. */
  under?(member: string): readonly string[]
  /** What labels may point at. Movements may follow those that a renderer can measure. */
  readonly parts: readonly string[]
  /** What a film may name here besides parts and controls, by the `id` of its schema. Only editors read it. */
  readonly names?: Readonly<Record<string, readonly string[]>>
  /** What verbs made for this kind write with, as an object of functions. Each beat, numbered, gets its own. */
  pen?(beat: number): object
  /** What else a viewer sees happen, besides controls that move. Asked for after the last beat. */
  happenings?(): readonly Moment[]
  /** The frame on which everything here is over, where the controls do not say. Asked for after the last beat. */
  end?(): number
  finish(ending: LayerEnding): LayerContent
}

/** One resource that a gallery shows alone. */
export interface Alone {
  readonly resource: string
  readonly options: Readonly<Record<string, string>>
  /** What to point at. */
  readonly part: string
  /** What the layer is called, which its parts and controls go by. */
  readonly name: string
  /** What the person asked for, by the kind of name, such as `{ Framing: 'wide' }`. */
  readonly names: Readonly<Record<string, string>>
}

/** Where controls stand before the first beat, by control. */
export type Begin = Readonly<Record<string, string>>

/** A layer of this kind in one of the film's own shots. */
export interface Used<Data> {
  readonly name: string
  readonly data: Data
  readonly begin: Begin
}

/** How a kind of layer shows one resource alone, for a gallery. */
export interface ShowsAlone<Data> {
  /** The kinds of name it must be told, as `vocabulary` calls them. */
  readonly needs: readonly string[]
  /** `film` is every such layer in the film's own shots, for whatever the film says of the same resource. */
  show(alone: Alone, film: readonly Used<Data>[]): { readonly data: Data; readonly begin: Begin }
}

export interface LayerKind<Shape extends z.ZodRawShape = z.ZodRawShape, Look = unknown> {
  /** What a shot says of such a layer, besides its kind, name, area, mask and renderer. */
  readonly data: z.ZodObject<Shape>
  /** What a profile may say about such layers, under `layers`. One that says nothing is read as `{}`. */
  readonly look?: z.ZodType<Look>
  /** The film's own files it needs. */
  files?(data: z.infer<z.ZodObject<Shape>>): readonly string[]
  /** The resources it names. `bound` finds what the film's profile answers a meaning with. Only these are read. */
  uses?(data: z.infer<z.ZodObject<Shape>>, bound: (meaning: string) => string | undefined): readonly string[]
  open(data: z.infer<z.ZodObject<Shape>>, setting: LayerSettingWith<Look>): OpenLayer
  /** Only for a kind that can show a resource by itself. */
  readonly alone?: ShowsAlone<z.infer<z.ZodObject<Shape>>>
}

/** Only gives a kind of layer its types. */
export function defineLayer<Shape extends z.ZodRawShape, Look = undefined>(
  kind: LayerKind<Shape, Look>,
): LayerKind<Shape, Look> {
  return kind
}
