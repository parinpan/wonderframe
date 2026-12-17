import { z } from 'zod'
import type { Action, ActionLibrary, Curve, Phrase, Verb } from './action'

/** Everything one film's actions need, loaded and ready. */
export interface ActionSet {
  readonly verbs: ReadonlyMap<string, Verb>
  readonly phrases: ReadonlyMap<string, Phrase>
  readonly curves: ReadonlyMap<string, Curve>
}

/** An action ready to play, some seconds after its beat. */
export interface TimedAction {
  readonly afterSeconds: number
  readonly action: Action
}

/** Loads what these actions use, and what their phrases use in turn. Names that nobody offers are left out. */
export async function gatherActions(
  actions: readonly Action[],
  curveNames: readonly string[],
  library: ActionLibrary,
): Promise<ActionSet> {
  const gathering = new Gathering(library)
  for (const name of curveNames) await gathering.addCurve(name)
  for (const action of actions) await gathering.add(action)
  return gathering
}

class Gathering implements ActionSet {
  readonly verbs = new Map<string, Verb>()
  readonly phrases = new Map<string, Phrase>()
  readonly curves = new Map<string, Curve>()

  constructor(private readonly library: ActionLibrary) {}

  /** `within` names the phrases that led here, so that one that uses itself is noticed. */
  async add(action: Action, within: readonly string[] = []): Promise<void> {
    const name = action.verb
    if (within.includes(name)) throw new Error(`the phrase "${name}" ends up using itself`)
    for (const text of textsIn(action)) await this.addCurve(text)
    const [verb, phrase] = [await this.library.verb(name), await this.library.phrase(name)]
    if (verb) this.verbs.set(name, verb)
    if (!phrase) return
    this.phrases.set(name, phrase)
    for (const inner of phrase.steps.flatMap((step) => step.actions)) await this.add(inner, [...within, name])
  }

  async addCurve(name: string): Promise<void> {
    const curve = this.curves.get(name) ?? (await this.library.curve(name))
    if (curve) this.curves.set(name, curve)
  }
}

/** What an action must say besides its verb, if anyone offers that verb. */
export function dataOf(name: string, { verbs, phrases }: ActionSet): z.ZodObject | undefined {
  const phrase = phrases.get(name)
  if (!phrase) return verbs.get(name)?.data
  const blanks = Object.entries(phrase.blanks).map(([blank, kind]) => [
    blank,
    kind === 'number' ? z.number() : z.string(),
  ])
  return z.strictObject(Object.fromEntries(blanks))
}

/** A phrase with its blanks filled. The data must already be what `dataOf` asks for. */
export function fillIn({ steps }: Phrase, data: Readonly<Record<string, unknown>>): TimedAction[] {
  const blank = (name: string) => {
    if (!(name in data)) throw new Error(`a phrase uses {${name}}, which is not one of its blanks`)
    return data[name]
  }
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
    const after = afterSeconds.reduce((sum, name) => sum + Number(fill(name)), 0)
    return actions.map((action) => ({ afterSeconds: after, action: fill(action) as Action }))
  })
}

function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : []
}
