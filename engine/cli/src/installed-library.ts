import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  type Additions,
  askedTwice,
  type Curve,
  type LayerKind,
  type Library,
  type Meaning,
  MeaningsSchema,
  NameSchema,
  type Phrase,
  PhraseSchema,
  type Verb,
} from '@wonderframe/core'
import { z } from 'zod'
import { readData } from './data-file'
import { exists } from './exists'

/** One owner of movements and kinds of layer: a package, or the film itself. */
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
  readonly layerFiles: Map<string, string>
  /** Files that play sources, in one compositor. */
  readonly playerFiles: Map<string, string>
  readonly meanings: Map<string, Meaning>
  /** What names mean in any look, by the kind of name. */
  readonly vocabulary: Map<string, string[]>
}

/** The movements and kinds of layer one film may use. Reading the lists runs no code; a file is loaded when it is used. */
export class InstalledLibrary implements Library {
  private static loadings = 0

  private constructor(
    private readonly lists: Lists,
    /** Files are loaded once for each of these. */
    private readonly loading: number,
  ) {}

  /** Players are only those for the compositor the film chose. */
  static async open(shelves: readonly Shelf[], compositor: string): Promise<InstalledLibrary> {
    const owners = shelves.map(({ owner }) => owner)
    const twice = owners.find((owner, index) => owners.indexOf(owner) !== index)
    if (twice) throw new Error(`two owners are called "${twice}", so nobody could tell apart what they add`)
    const lists: Lists = {
      verbFiles: new Map(),
      curveFiles: new Map(),
      phrases: new Map(),
      layerFiles: new Map(),
      playerFiles: new Map(),
      meanings: new Map(),
      vocabulary: new Map(),
    }
    for (const shelf of shelves) await list(shelf, lists, compositor)
    return new InstalledLibrary(lists, 0)
  }

  afresh(): Library {
    InstalledLibrary.loadings += 1
    return new InstalledLibrary(this.lists, InstalledLibrary.loadings)
  }

  get names(): readonly string[] {
    return [...this.lists.verbFiles.keys(), ...this.lists.phrases.keys()]
  }

  get curveNames(): readonly string[] {
    return [...this.lists.curveFiles.keys()]
  }

  get layerNames(): readonly string[] {
    return [...this.lists.layerFiles.keys()]
  }

  /** Where each player is. A compositor loads them itself, in its own way. */
  get players(): Readonly<Record<string, string>> {
    return Object.fromEntries(this.lists.playerFiles)
  }

  /** What a film may ask for by meaning. */
  get meanings(): Readonly<Record<string, Meaning>> {
    return Object.fromEntries(this.lists.meanings)
  }

  get vocabulary(): Readonly<Record<string, readonly string[]>> {
    return Object.fromEntries(this.lists.vocabulary)
  }

  async layer(name: string): Promise<LayerKind | undefined> {
    const kind = await this.load<LayerKind>(this.lists.layerFiles.get(name))
    if (kind && !(typeof kind.open === 'function' && kind.data instanceof z.ZodObject)) {
      throw new Error(`"${name}" is not a kind of layer: its file must export one made with defineLayer, by default`)
    }
    const [taken] = kind ? askedTwice(kind) : []
    if (taken)
      throw new Error(`"${name}" asks for "${taken}", which every layer may say already; call it something else`)
    return kind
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

async function list(shelf: Shelf, lists: Lists, compositor: string): Promise<void> {
  const { folder, adds } = shelf
  listFiles(shelf, lists, compositor)
  // Anything else fails by name as soon as a film uses it. A player would fail only once every layer is drawn.
  for (const [name, file] of Object.entries(adds.players?.[compositor] ?? {})) {
    if (!(await exists(join(folder, file))))
      throw new Error(`the player "${nameIn(shelf, name)}" should be ${file}, and is not there`)
  }
  if (adds.meanings !== undefined) await listMeanings(shelf, join(folder, adds.meanings), lists)
  if (adds.phrases !== undefined) await listPhrases(shelf, join(folder, adds.phrases), lists)
}

function nameIn({ owner }: Shelf, name: string): string {
  return owner === null ? name : `${owner}/${name}`
}

function listFiles(shelf: Shelf, lists: Lists, compositor: string): void {
  const { folder, adds } = shelf
  const files: readonly (readonly [Map<string, string>, Readonly<Record<string, string>> | undefined])[] = [
    [lists.verbFiles, adds.verbs],
    [lists.curveFiles, adds.curves],
    [lists.layerFiles, adds.layers],
    [lists.playerFiles, adds.players?.[compositor]],
  ]
  for (const [place, added = {}] of files) {
    for (const [name, file] of Object.entries(added)) place.set(nameIn(shelf, name), join(folder, file))
  }
}

async function listMeanings(shelf: Shelf, file: string, { meanings, vocabulary }: Lists): Promise<void> {
  const { fits = {}, names = {} } = await readData(file, MeaningsSchema)
  for (const [name, meaning] of Object.entries(fits)) meanings.set(nameIn(shelf, name), meaning)
  for (const [kind, all] of Object.entries(names)) {
    vocabulary.set(kind, [...(vocabulary.get(kind) ?? []), ...Object.keys(all)])
  }
}

async function listPhrases(shelf: Shelf, file: string, { verbFiles, phrases }: Lists): Promise<void> {
  for (const [name, phrase] of Object.entries(await readData(file, PhrasesSchema))) {
    const full = nameIn(shelf, name)
    if (verbFiles.has(full)) throw new Error(`"${full}" is both a verb and a phrase`)
    phrases.set(full, phrase)
  }
}
