import { z } from 'zod'
import type { LabelRequest, Moment, PlacedTitle } from './cut'
import type { LayerKind } from './layer-kind'
import { BlankSchema, NameSchema } from './names'
import type { Style } from './style'

/*
 * How anyone adds movement without touching the engine or a renderer. A verb is a small function, a phrase is data
 * made of other actions, and a curve is how a movement speeds up and slows down. The engine's own are in
 * `engine/standard`, and come in through the same door as everyone else's.
 */

/** `run`, or `owner/name` for anything that is not the engine's own. */
export const OwnedNameSchema = z.string().regex(/^([a-z][a-z0-9-]*\/)?[a-z][a-z0-9-]*$/, 'use name or owner/name')

/** What a beat does. The verb decides what else must be said. */
export const ActionSchema = z.looseObject({ verb: OwnedNameSchema }).meta({ id: 'Action' })
export type Action = z.infer<typeof ActionSchema>

/** `gate.bolt`: a cast member and one of its parts or controls. What it contains has longer names. */
const TargetSchema = z.string().regex(/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/, 'use cast-member.name')

/*
 * Names that depend on the project, for verbs to use in their own data. Each has an id, so that `wf check` can write
 * a schema in which an editor offers the ones that exist.
 */
export const PartSchema = TargetSchema.meta({ id: 'Part' })
export const ControlSchema = TargetSchema.meta({ id: 'Control' })
export const MarkSchema = TargetSchema.meta({ id: 'Mark' })
export const PositionSchema = NameSchema.meta({ id: 'Position' })
export const FramingSchema = NameSchema.meta({ id: 'Framing' })
export const WordsKeySchema = NameSchema.meta({ id: 'WordsKey' })
export const CurveNameSchema = OwnedNameSchema.meta({ id: 'CurveName' })

/**
 * How far a movement has got, given the share of its time that has passed. It is never asked about a share below 0.
 * Past 1 it must come to rest at 1, though it may still swing a little on the way.
 */
export type Curve = (share: number) => number

/** Something worked out for a frame. Asked for frames in any order, it must always give the same answer. */
export type ValueAt = (frame: number, shot: { readonly durationInFrames: number }) => number

export type Place = readonly [x: number, y: number, z: number]

/** One control: of a cast member, of a camera, or of a layer. */
export interface ControlPen {
  /** How long a move takes when nobody says, and along which curve. Not every control has a usual way. */
  readonly seconds: number | undefined
  readonly curve: string | undefined
  /** Where one of its named positions is. */
  at(position: string): number
  /** Goes there from wherever it was left. One at a time: the next may not begin before this has finished. */
  move(move: Moment & { readonly to: number; readonly curve: Curve }): void
  /**
   * Adds to it, or multiplies it, on every frame, whatever else it is doing. Its contract says which, or refuses.
   * `happens` says when a viewer sees something change. Without it, this is background: it does not count as something
   * happening, and the shot does not wait for it.
   */
  layer(valueAt: ValueAt, happens?: Moment): void
}

/**
 * All a verb can see, and all it can write to. There is no renderer, file or clock here. It is closed when `play`
 * returns, so ask for pens and places there, not while a frame is worked out.
 */
export interface Score {
  readonly fps: number
  readonly pacing: Style['pacing']
  /** The frame on which the beat's word is heard. */
  readonly heard: number
  /** A little earlier, so that a movement is under way when its word is heard. */
  readonly early: number
  /** When another word in this shot is heard, for what waits for two. */
  frameOf(cue: string, plusSeconds?: number): number
  /** At least one. */
  framesFor(seconds: number): number
  curve(name: string): Curve
  /** From the words file. Empty, and reported, when there are none. */
  words(key: string): string
  control(target: string): ControlPen
  /**
   * Where a part is on each frame, in the scene's own units. It is measured, so what it belongs to may not follow
   * anything itself. `lateFrames` is how far behind the frame it will be asked for. With `seenFrom`, a member on the
   * same layer, the place is measured from where the film put that member, and turned and sized as that member is, so
   * that nobody has to say twice where it stands.
   */
  place(target: string, how?: { readonly lateFrames?: number; readonly seenFrom?: string }): (frame: number) => Place
  /** Words tied to a part. */
  label(label: LabelRequest): void
  /** Words on their own. */
  write(title: PlacedTitle): void
  /**
   * What only one kind of layer offers, such as a camera, on whichever layer has this part. Each kind says what its pen
   * can do. Undefined, and reported, when the part is somewhere else.
   */
  penOf(kind: string, target: string): object | undefined
  /** Says what is wrong, in plain words. The shot is named already. */
  report(problem: string): void
}

export interface Verb<Shape extends z.ZodRawShape = z.ZodRawShape> {
  /** What an action must say besides `verb`. */
  readonly data: z.ZodObject<Shape>
  play(data: z.infer<z.ZodObject<Shape>>, score: Score): void
}

/** Only gives a verb its types. */
export function defineVerb<Shape extends z.ZodRawShape>(verb: Verb<Shape>): Verb<Shape> {
  return verb
}

const NO_NUMBERS = 'a phrase may not state a number of its own; make it a blank'

/** Other actions, one after another, with blanks for a film to fill. `"{turns}"` is filled in wherever it stands. */
export const PhraseSchema = z
  .strictObject({
    summary: z.string().min(1),
    blanks: z.record(BlankSchema, z.enum(['text', 'number'])),
    steps: z
      .array(
        z.strictObject({
          /** How long after the beat: the sum of these blanks. */
          afterSeconds: z.array(z.string().regex(/^\{\w+\}$/)).optional(),
          actions: z.array(ActionSchema).min(1),
        }),
      )
      .min(1)
      .refine((steps) => !holdsNumber(steps), NO_NUMBERS),
  })
  .superRefine(({ blanks, steps }, context) => {
    const used = new Set([...JSON.stringify(steps).matchAll(/\{(\w+)\}/g)].map(([, name = '']) => name))
    for (const name of used) {
      if (!Object.hasOwn(blanks, name)) context.addIssue(`it uses {${name}}, which is not one of its blanks`)
    }
  })
export type Phrase = z.infer<typeof PhraseSchema>

function holdsNumber(value: unknown): boolean {
  if (typeof value === 'number') return true
  return typeof value === 'object' && value !== null && Object.values(value).some(holdsNumber)
}

/** Finds actions, curves and kinds of layer by name, loading only what is asked for. */
export interface Library {
  /** Every verb and phrase a film here may use. */
  readonly names: readonly string[]
  readonly curveNames: readonly string[]
  verb(name: string): Promise<Verb | undefined>
  phrase(name: string): Promise<Phrase | undefined>
  curve(name: string): Promise<Curve | undefined>
  readonly layerNames: readonly string[]
  layer(name: string): Promise<LayerKind | undefined>
  /** The same things, loaded anew, so that nothing one remembers from a shot can reach the next. */
  afresh(): Library
}
