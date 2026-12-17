import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  type ActionLibrary,
  type Additions,
  type Curve,
  NameSchema,
  type Phrase,
  PhraseSchema,
  type Verb,
} from '@wonderframe/core'
import { z } from 'zod'
import { readData } from './data-file'

/** One owner of verbs, curves and phrases: a package, or the film itself. */
export interface Shelf {
  /** Null for the engine's own, which need no owner's name. */
  readonly owner: string | null
  readonly folder: string
  readonly adds: Additions
}

const PhrasesSchema = z.record(NameSchema, PhraseSchema)

/** The actions and curves one film may use. Reading the lists runs no code; a file is loaded when it is used. */
export class InstalledActions implements ActionLibrary {
  private readonly verbFiles = new Map<string, string>()
  private readonly curveFiles = new Map<string, string>()
  private readonly phrases = new Map<string, Phrase>()

  static async open(shelves: readonly Shelf[]): Promise<InstalledActions> {
    const owners = shelves.map(({ owner }) => owner)
    const twice = owners.find((owner, index) => owners.indexOf(owner) !== index)
    if (twice) throw new Error(`two owners are called "${twice}", so nobody could tell their actions apart`)
    const actions = new InstalledActions()
    for (const shelf of shelves) await actions.list(shelf)
    return actions
  }

  private async list({ owner, folder, adds }: Shelf): Promise<void> {
    const named = (name: string) => (owner === null ? name : `${owner}/${name}`)
    for (const [name, file] of Object.entries(adds.verbs ?? {})) this.verbFiles.set(named(name), join(folder, file))
    for (const [name, file] of Object.entries(adds.curves ?? {})) this.curveFiles.set(named(name), join(folder, file))
    if (adds.phrases === undefined) return
    const phrases = await readData(join(folder, adds.phrases), PhrasesSchema)
    for (const [name, phrase] of Object.entries(phrases)) {
      if (this.verbFiles.has(named(name))) throw new Error(`"${named(name)}" is both a verb and a phrase`)
      this.phrases.set(named(name), phrase)
    }
  }

  get names(): readonly string[] {
    return [...this.verbFiles.keys(), ...this.phrases.keys()]
  }

  get curveNames(): readonly string[] {
    return [...this.curveFiles.keys()]
  }

  async verb(name: string): Promise<Verb | undefined> {
    const verb = await load<Verb>(this.verbFiles.get(name))
    if (verb && !(typeof verb.play === 'function' && verb.data instanceof z.ZodObject)) {
      throw new Error(`"${name}" is not a verb: its file must export one made with defineVerb, by default`)
    }
    return verb
  }

  async phrase(name: string): Promise<Phrase | undefined> {
    return this.phrases.get(name)
  }

  async curve(name: string): Promise<Curve | undefined> {
    const curve = await load<Curve>(this.curveFiles.get(name))
    if (curve && typeof curve !== 'function')
      throw new Error(`"${name}" is not a curve: its file must export a function`)
    return curve
  }
}

async function load<Part>(file: string | undefined): Promise<Part | undefined> {
  if (file === undefined) return undefined
  const module: { default?: Part } = await import(pathToFileURL(file).href)
  if (module.default === undefined) throw new Error(`${file} exports nothing by default`)
  return module.default
}
