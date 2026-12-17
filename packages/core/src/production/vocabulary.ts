import type { Action, Beat, Production, Shot } from './production'

/** Names each resource publishes. The library generates this from the contracts. */
export interface ResourceNames {
  readonly anchors: string
  /** Driver name to its named positions. */
  readonly drivers: Readonly<Record<string, string>>
  readonly options: Readonly<Record<string, string>>
}
export type Names = Readonly<Record<string, ResourceNames>>

type Part<N extends Names> = {
  [Id in keyof N & string]: Id | { readonly id: Id; readonly options: Partial<N[Id]['options']> }
}[keyof N & string]
type IdOf<P> = P extends { readonly id: infer Id extends string } ? Id : P extends string ? P : never
type Cast<N extends Names> = Readonly<Record<string, Part<N>>>
type AnchorOf<N extends Names, C> = { [A in keyof C & string]: `${A}.${N[IdOf<C[A]>]['anchors']}` }[keyof C & string]
type DriverOf<N extends Names, C> = {
  [A in keyof C & string]: `${A}.${keyof N[IdOf<C[A]>]['drivers'] & string}`
}[keyof C & string]

type Attend = Extract<Action, { verb: 'attend' }>
type Run = Extract<Action, { verb: 'run' }>
type Reveal = Extract<Action, { verb: 'reveal' }>
type Annotate = Extract<Action, { verb: 'annotate' }>
type CameraMove = Extract<Action, { verb: 'camera' }>
type Aimed<A extends Action, T extends string> = A & { readonly target: T }

interface Paced {
  readonly seconds?: number
}

/** Move the viewer's eye: focus, the attention light and, later, the guide's gaze together. */
export function attend<const T extends string>(target: T): Aimed<Attend, T> {
  return { verb: 'attend', target }
}

/** Work one of a subject's controls until it reaches a named position. */
export function run<const T extends string>(target: T, options: { readonly to: string } & Paced): Aimed<Run, T> {
  return { verb: 'run', target, ...options }
}

/** Show what is inside or behind something. */
export function reveal<const T extends string>(target: T, options: { readonly as: string } & Paced): Aimed<Reveal, T> {
  return { verb: 'reveal', target, ...options }
}

/** Put words, from the words file, beside something. */
export function annotate<const T extends string>(
  target: T,
  words: string,
  options: { readonly side: Annotate['side'] } & Paced,
): Aimed<Annotate, T> {
  return { verb: 'annotate', target, words, ...options }
}

/** Travel to a new view during a shot. */
export function moveCamera<const T extends string>(
  on: T,
  framing: string,
  options: Paced = {},
): CameraMove & { readonly on: T } {
  return { verb: 'camera', on, framing, ...options }
}

/** Do things when a marked word is spoken. `plusSeconds` shifts them after it, or before if negative. */
export function at<const A extends readonly Action[]>(
  when: string | { readonly cue: string; readonly plusSeconds: number },
  ...actions: A
): Omit<Beat, 'actions'> & { actions: A } {
  return typeof when === 'string' ? { cue: when, actions } : { ...when, actions }
}

export interface TypedShot<N extends Names, C extends Cast<N>> {
  readonly set: Part<N>
  readonly cast: C
  readonly say: string
  readonly camera: { readonly on: AnchorOf<N, C>; readonly framing: string }
  readonly begin?: Partial<Record<DriverOf<N, C>, string>>
  readonly beats: readonly (Omit<Beat, 'actions'> & {
    readonly actions: readonly (
      | Aimed<Attend | Reveal | Annotate, AnchorOf<N, C>>
      | Aimed<Run, DriverOf<N, C>>
      | (CameraMove & { readonly on: AnchorOf<N, C> })
    )[]
  })[]
  readonly allow?: Shot['allow']
}

/** The same vocabulary, but misspelled resources, anchors and drivers fail to compile. */
export function typedShot<N extends Names>() {
  return <const C extends Cast<N>>(id: string, shot: TypedShot<N, C>): Shot => {
    const part = (given: Part<N>): Shot['set'] => (typeof given === 'string' ? { id: given } : (given as Shot['set']))
    const { set, cast, begin, beats, ...rest } = shot
    return {
      id,
      ...rest,
      set: part(set),
      cast: Object.fromEntries(Object.entries(cast).map(([alias, given]) => [alias, part(given)])),
      beats: beats as unknown as Beat[],
      ...(begin && { begin: begin as Record<string, string> }),
    }
  }
}

export function production(
  id: string,
  options: { readonly maximumSeconds?: number; readonly shots: readonly Shot[] },
): Production {
  return { id, ...options, shots: [...options.shots] }
}
