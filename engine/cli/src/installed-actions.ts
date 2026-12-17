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

/** Where everything on offer is kept. */
interface Lists {
  readonly verbFiles: Map<string, string>
  readonly curveFiles: Map<string, string>
  readonly phrases: Map<string, Phrase>
}

/** The actions and curves one film may use. Reading the lists runs no code; a file is loaded when it is used. */
export class InstalledActions implements ActionLibrary {
  private static loadings = 0

  private constructor(
    private readonly lists: Lists,
    /** Files are loaded once for each of these. */
    private readonly loading: number,
  ) {}

  static async open(shelves: readonly Shelf[]): Promise<InstalledActions> {
    const owners = shelves.map(({ owner }) => owner)
    const twice = owners.find((owner, index) => owners.indexOf(owner) !== index)
    if (twice) throw new Error(`two owners are called "${twice}", so nobody could tell their actions apart`)
    const lists: Lists = { verbFiles: new Map(), curveFiles: new Map(), phrases: new Map() }
    for (const shelf of shelves) await list(shelf, lists)
    return new InstalledActions(lists, 0)
  }

  afresh(): ActionLibrary {
    InstalledActions.loadings += 1
    return new InstalledActions(this.lists, InstalledActions.loadings)
  }

  get names(): readonly string[] {
    return [...this.lists.verbFiles.keys(), ...this.lists.phrases.keys()]
  }

  get curveNames(): readonly string[] {
    return [...this.lists.curveFiles.keys()]
  }

  async verb(name: string): Promise<Verb | undefined> {
    const verb = await this.load<Verb>(this.lists.verbFiles.get(name))
    if (verb && !(typeof verb.play === 'function' && verb.data instanceof z.ZodObject)) {
      throw new Error(`"${name}" is not a verb: its file must export one made with defineVerb, by default`)
    }
    return verb
  }

  async phrase(name: string): Promise<Phrase | undefined> {
    return this.lists.phrases.get(name)
  }

  async curve(name: string): Promise<Curve | undefined> {
    const curve = await this.load<Curve>(this.lists.curveFiles.get(name))
    if (curve && typeof curve !== 'function')
      throw new Error(`"${name}" is not a curve: its file must export a function`)
    return curve
  }

  private async load<Part>(file: string | undefined): Promise<Part | undefined> {
    if (file === undefined) return undefined
    const url = pathToFileURL(file)
    if (this.loading > 0) url.searchParams.set('loading', String(this.loading))
    const module: { default?: Part } = await import(url.href)
    if (module.default === undefined) throw new Error(`${file} exports nothing by default`)
    return module.default
  }
}

async function list({ owner, folder, adds }: Shelf, { verbFiles, curveFiles, phrases }: Lists): Promise<void> {
  const named = (name: string) => (owner === null ? name : `${owner}/${name}`)
  for (const [name, file] of Object.entries(adds.verbs ?? {})) verbFiles.set(named(name), join(folder, file))
  for (const [name, file] of Object.entries(adds.curves ?? {})) curveFiles.set(named(name), join(folder, file))
  if (adds.phrases === undefined) return
  for (const [name, phrase] of Object.entries(await readData(join(folder, adds.phrases), PhrasesSchema))) {
    if (verbFiles.has(named(name))) throw new Error(`"${named(name)}" is both a verb and a phrase`)
    phrases.set(named(name), phrase)
  }
}
