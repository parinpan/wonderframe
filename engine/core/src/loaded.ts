import { z } from 'zod'
import type { Action, Curve, Library, Phrase, Verb } from './action'
import type { LayerKind } from './layer-kind'
import { lookUp } from './names'

/** Everything one film uses of its library, loaded and ready. */
export interface Loaded {
  readonly verbs: ReadonlyMap<string, Verb>
  readonly phrases: ReadonlyMap<string, Phrase>
  readonly curves: ReadonlyMap<string, Curve>
  readonly layers: ReadonlyMap<string, LayerKind>
}

/** An action ready to play, once these have passed, one after another. */
export interface TimedAction {
  readonly afterSeconds: readonly number[]
  readonly action: Action
}

/** What to look for: a film's own actions and layers, and curves that its cast names. */
export interface Used {
  readonly actions: readonly Action[]
  readonly layers: readonly string[]
  readonly curves: readonly string[]
}

/** Loads what a film uses, and what its phrases use in turn. Names that nobody offers are left out. */
export async function gather({ actions, layers, curves }: Used, library: Library): Promise<Loaded> {
  const gathering = new Gathering(library)
  for (const name of curves) await gathering.addCurve(name)
  for (const name of layers) await gathering.addLayer(name)
  for (const action of actions) await gathering.add(action)
  return gathering
}

class Gathering implements Loaded {
  readonly verbs = new Map<string, Verb>()
  readonly phrases = new Map<string, Phrase>()
  readonly curves = new Map<string, Curve>()
  readonly layers = new Map<string, LayerKind>()

  constructor(private readonly library: Library) {}

  /** `within` names the phrases that led here, so that one that uses itself is noticed. */
  async add(action: Action, within: readonly string[] = []): Promise<void> {
    const name = action.verb
    if (within.includes(name)) throw new Error(`the phrase "${name}" ends up using itself`)
    for (const text of textsIn(action)) await this.addCurve(text)
    const [verb, phrase] = [await this.library.verb(name), await this.library.phrase(name)]
    if (verb) this.verbs.set(name, verb)
    if (!phrase) return
    this.phrases.set(name, phrase)
    for (const { action: inner } of fillIn(phrase, action)) await this.add(inner, [...within, name])
  }

  async addLayer(name: string): Promise<void> {
    const kind = await this.library.layer(name)
    if (kind) this.layers.set(name, kind)
  }

  async addCurve(name: string): Promise<void> {
    const curve = this.curves.get(name) ?? (await this.library.curve(name))
    if (curve) this.curves.set(name, curve)
  }
}

/** What an action must say besides its verb, if anyone offers that verb. */
export function dataOf(name: string, { verbs, phrases }: Pick<Loaded, 'verbs' | 'phrases'>): z.ZodObject | undefined {
  const phrase = phrases.get(name)
  // Strict, so that a misspelled field is never ignored.
  if (!phrase) return verbs.get(name)?.data.strict()
  const blanks = Object.entries(phrase.blanks).map(([blank, kind]) => [
    blank,
    kind === 'number' ? z.number() : z.string(),
  ])
  return z.strictObject(Object.fromEntries(blanks))
}

/** A phrase with its blanks filled. One that the data leaves out stays as it is written. */
export function fillIn({ steps }: Phrase, data: Readonly<Record<string, unknown>>): TimedAction[] {
  const blank = (name: string) => lookUp(data, name) ?? `{${name}}`
  const fill = (value: unknown): unknown => {
    if (typeof value === 'string') {
      const [, whole] = /^\{(\w+)\}$/.exec(value) ?? []
      return whole ? blank(whole) : value.replace(/\{(\w+)\}/g, (_, name: string) => String(blank(name)))
    }
    if (Array.isArray(value)) return value.map(fill)
    if (typeof value !== 'object' || value === null) return value
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, fill(inner)]))
  }
  return steps.flatMap(({ afterSeconds = [], actions }) => {
    const after = afterSeconds.map((name) => Number(fill(name)))
    return actions.map((action) => ({ afterSeconds: after, action: fill(action) as Action }))
  })
}

function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : []
}
