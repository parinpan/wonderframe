import { createHash } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { locksOf, ProcessLock } from '@wonderframe/cache'
import {
  type Catalogue,
  isDressed,
  type LayerKind,
  madeOf,
  type Production,
  type Project,
  type ProjectChoices,
  type Resource,
  type Shot,
  toldTo,
  type Used,
  type Words,
} from '@wonderframe/core'
import { z } from 'zod'
import { hashOfData } from './film-lock'
import { ProjectFolder } from './project-folder'
import { ResourceLibrary } from './resource-library'
import type { Picture } from './studio'
import { writeWhole } from './write-whole'

/*
 * Every resource a film may use, drawn alone in its look: every combination of its options, and its whole, or each of
 * its parts where it has no whole. A preview is drawn again only when something it is made from changed.
 */

/** How a gallery shows a thing alone: a kind of layer that can, and the names that the person chose for it. */
export interface Showing {
  readonly kind: string
  readonly layer: LayerKind
  /** By the kind of name, such as `{ Framing: 'wide' }`. */
  readonly names: Readonly<Record<string, string>>
}

/** What a preview is of. */
export interface Subject {
  readonly resource: string
  readonly options: Readonly<Record<string, string>>
  readonly part: string
}

/** One picture of the gallery, and the shot that draws it. */
export interface Preview extends Subject {
  /** Also the name of its shot. */
  readonly id: string
  readonly shot: Shot
}

/** Draws these previews, and gives each one's picture, or why there is none. */
export type DrawPreviews = (previews: readonly Preview[]) => Promise<ReadonlyMap<string, Picture | Error>>

export interface GalleryResult {
  readonly page: string
  readonly drawn: number
  readonly unchanged: number
  readonly failed: number
}

const WHOLE = 'whole'
/** What the layer of a preview is called. Its parts and controls go by it. */
const LAYER = 'alone'
const SHOT_SECONDS = 1
const KEY_SHOWN = 16
const PICTURES = 'pictures'
/** Parts of a package that nothing is drawn from, or that are weighed one resource at a time. */
const NOT_DRAWN_FROM = new Set(['node_modules', 'test', 'docs', 'films', 'resources', 'plates', '__pycache__'])
const STILL = { check: 'stillness', because: 'A preview shows one thing standing still, and nothing else.' }
/** How a refusal names a shot of the gallery. */
const NAMED = /^\s*(p-[0-9a-f]{16}): (.+)$/

const MadeSchema = z.strictObject({
  /** What each file came to, by when it was written, which file it is and its size. */
  files: z.record(z.string(), z.tuple([z.string(), z.string()])),
  previews: z.record(
    z.string(),
    z.strictObject({
      key: z.string(),
      picture: z.string().nullable(),
      /** Why there is no picture, or what the checks found in it. */
      why: z.array(z.string()),
    }),
  ),
})
type Made = z.infer<typeof MadeSchema>

/**
 * The kind of layer that shows things alone, and the names it needs, from what the person said: `framing=wide`, and
 * `layer=<kind>` where several kinds could.
 */
export async function showingFor(project: Project, asked: Readonly<Record<string, string>>): Promise<Showing> {
  const { layer: chosen, ...names } = asked
  const kinds: { kind: string; layer: LayerKind }[] = []
  for (const kind of project.library.layerNames) {
    const layer = await project.library.layer(kind)
    if (layer?.alone && (chosen === undefined || chosen === kind)) kinds.push({ kind, layer })
  }
  const [only, ...others] = kinds
  if (!only) throw new Error(`no kind of layer here ${chosen ? `called "${chosen}" ` : ''}can show a thing alone`)
  if (others.length > 0)
    throw new Error(
      `say which kind of layer shows each thing: layer=${kinds.map(({ kind }) => kind).join(' or layer=')}`,
    )
  const needs = only.layer.alone?.needs ?? []
  const named = Object.fromEntries(
    Object.entries(names).map(([name, value]) => [
      needs.find((need) => need.toLowerCase() === name.toLowerCase()) ?? name,
      value,
    ]),
  )
  const strange = Object.keys(named).filter((name) => !needs.includes(name))
  const missing = needs.filter((need) => named[need] === undefined)
  if (strange.length + missing.length > 0) {
    const choices = needs.map(
      (need) => `${need.toLowerCase()}=<${(project.vocabulary[need] ?? []).join('|') || 'name'}>`,
    )
    const wrong = [
      ...missing.map((need) => `no ${need.toLowerCase()}`),
      ...strange.map((name) => `nothing called ${name}`),
    ]
    throw new Error(`${wrong.join(', ')}; say how each thing is shown: ${choices.join(' ')}`)
  }
  return { ...only, names: named }
}

/** A film's own folder, choices and resources, but with previews for shots, and no voice, reviews or workflow. */
export class GalleryFolder extends ProjectFolder {
  constructor(
    private readonly film: ProjectFolder,
    private readonly shots: readonly Shot[],
  ) {
    super(film.id, dirname(film.path), film.called)
  }

  override async choices(): Promise<ProjectChoices> {
    const { workflow: _, ...choices } = await this.film.choices()
    return { ...choices, narrator: null, reviews: [] }
  }

  override async production(): Promise<Production> {
    return { id: this.id, shots: [...this.shots] }
  }

  override async words(): Promise<Words> {
    return {}
  }
}

export class Gallery {
  private readonly made: string

  private constructor(
    /** Where its page and pictures are kept. */
    private readonly folder: string,
    private readonly project: Project,
    private readonly film: ProjectFolder,
    private readonly showing: Showing,
    /** The repository, whose lockfile says which version of every outside package is used. */
    private readonly root: string,
  ) {
    this.made = join(folder, 'made.json')
  }

  /** Kept in the film's cache, apart for each look. */
  static at(
    { root, cacheFolder }: { readonly root: string; readonly cacheFolder: string },
    project: Project,
    film: ProjectFolder,
    showing: Showing,
  ): Gallery {
    return new Gallery(join(cacheFolder, 'gallery', project.profile.id), project, film, showing, root)
  }

  /** Every preview, by what it is made from. Draws nothing. */
  async plan(owners: readonly string[] = []): Promise<{
    /** Every resource, whether or not it has a preview. */
    readonly ids: readonly string[]
    readonly previews: readonly Preview[]
    readonly keys: ReadonlyMap<string, string>
    readonly catalogue: Catalogue
    readonly wrong: readonly string[]
    readonly files: Made['files']
  }> {
    const unknown = owners.filter((name) => !this.project.owners.some((owner) => owner.name === name))
    if (unknown.length > 0) {
      const known = this.project.owners.map(({ name }) => name).join(', ')
      throw new Error(`${this.film.called} uses no ${unknown.join(' or ')}; it uses ${known}`)
    }
    const library = new ResourceLibrary(this.project.owners)
    const ids = (await library.ids()).filter((id) => owners.length === 0 || owners.includes(ownerOf(id)))
    const { catalogue, missing } = await library.load(ids)
    const film = await this.used()
    const previews = ids.flatMap((id) => {
      const resource = catalogue.find(id)
      return resource ? subjectsOf(resource, catalogue).map((subject) => this.previewOf(subject, film)) : []
    })
    const hashes = new FileHashes((await this.read()).files)
    const shared = await this.shared(hashes)
    const folders = new Map<string, ReturnType<FileHashes['folder']>>()
    const folderOf = ({ id, folder }: Resource) => {
      const hashed = folders.get(id) ?? hashes.folder(folder)
      folders.set(id, hashed)
      return hashed
    }
    const trees = new Map<string, Promise<string>>()
    // Everything it reaches, once each, so that two resources that use each other are no trouble.
    const treeOf = async (resource: Resource): Promise<string> => {
      const reached = new Map<string, Resource>()
      for (const waiting = [resource]; waiting.length > 0; ) {
        const next = waiting.pop()
        if (!next || reached.has(next.id)) continue
        reached.set(next.id, next)
        waiting.push(...madeOf(next).flatMap((id) => catalogue.find(id) ?? []))
      }
      const sorted = [...reached.values()].sort((one, other) => one.id.localeCompare(other.id))
      return hashOfData(await Promise.all(sorted.map(async (each) => [each.id, await folderOf(each)])))
    }
    const keys = new Map<string, string>()
    for (const { id, resource, shot } of previews) {
      const found = catalogue.find(resource)
      if (!found) continue
      const tree = trees.get(found.id) ?? treeOf(found)
      trees.set(found.id, tree)
      keys.set(id, hashOfData([shared, await tree, shot]))
    }
    return { ids, previews, keys, catalogue, wrong: missing, files: hashes.known }
  }

  /** Draws what changed, forgets what is gone, and writes the page. */
  async update(owners: readonly string[], draw: DrawPreviews): Promise<GalleryResult> {
    await mkdir(this.folder, { recursive: true })
    // Two at once would each remove the pictures the other had just made.
    const lock = await ProcessLock.take(join(await locksOf(this.folder), 'gallery'), () =>
      console.log('waiting for another wf gallery of this film and look'),
    )
    try {
      return await this.updateHeld(owners, draw)
    } finally {
      lock.release()
    }
  }

  private async updateHeld(owners: readonly string[], draw: DrawPreviews): Promise<GalleryResult> {
    const { ids, previews, keys, catalogue, wrong, files } = await this.plan(owners)
    const before = (await this.read()).previews
    await mkdir(join(this.folder, PICTURES), { recursive: true })
    const changed: Preview[] = []
    for (const preview of previews)
      if (!(await this.isCurrent(before[preview.id], keys.get(preview.id)))) changed.push(preview)

    const drawn = new Map(changed.length > 0 ? await draw(changed) : [])
    for (const { id } of changed) if (!drawn.has(id)) drawn.set(id, new Error('it was asked for, and not drawn'))
    const after: Made['previews'] = {}
    for (const { id } of previews) after[id] = await this.kept(drawn.get(id), keys.get(id) ?? '', before[id])
    const failed = [...drawn.values()].filter((result) => result instanceof Error).length
    await this.forgetAllBut(after)

    await writeWhole(this.made, JSON.stringify({ files, previews: after }))
    const page = join(this.folder, 'index.html')
    const shown = { ids, previews, made: after, catalogue, wrong }
    await writeWhole(page, pageOf(this.film.called, this.project, shown))
    return { page, drawn: changed.length - failed, unchanged: previews.length - changed.length, failed }
  }

  /** One that could not be drawn is tried again, as what stopped it may have been passing. */
  private async isCurrent(made: Made['previews'][string] | undefined, key: string | undefined): Promise<boolean> {
    const picture = made?.picture
    return made?.key === key && typeof picture === 'string' && (await exists(join(this.folder, picture)))
  }

  /** What is kept of one preview: its new picture, why there is none, or what it had, where it was not drawn. */
  private async kept(
    result: Picture | Error | undefined,
    key: string,
    before: Made['previews'][string] | undefined,
  ): Promise<Made['previews'][string]> {
    if (result === undefined) return before ?? { key: '', picture: null, why: ['never drawn'] }
    if (result instanceof Error) return { key, picture: null, why: [result.message] }
    const picture = `${PICTURES}/${key.slice(0, KEY_SHOWN)}.png`
    await copyFile(result.file, join(this.folder, picture))
    return { key, picture, why: [...result.problems] }
  }

  /** Removes the pictures that nothing shows any more. */
  private async forgetAllBut(made: Made['previews']): Promise<void> {
    const shown = new Set(Object.values(made).flatMap(({ picture }) => picture ?? []))
    for (const file of await readdir(join(this.folder, PICTURES))) {
      if (!shown.has(`${PICTURES}/${file}`)) await rm(join(this.folder, PICTURES, file), { force: true })
    }
  }

  private previewOf(subject: Subject, film: readonly Used<Record<string, unknown>>[]): Preview {
    const id = `p-${hashOfData(subject).slice(0, KEY_SHOWN)}`
    const { kind, layer, names } = this.showing
    const { data, begin } = layer.alone?.show({ ...subject, name: LAYER, names }, film) ?? { data: {}, begin: {} }
    const layers = [{ kind, name: LAYER, ...(data as object) }]
    const started = Object.keys(begin).length > 0 ? { begin } : {}
    return { id, ...subject, shot: { id, seconds: SHOT_SECONDS, layers, ...started, beats: [], allow: [STILL] } }
  }

  /** Every layer of the showing kind in the film's own shots. A film that cannot be read lends nothing. */
  private async used(): Promise<Used<Record<string, unknown>>[]> {
    const { kind, layer } = this.showing
    const production = await this.film.production().catch(() => ({ shots: [] }) as Pick<Production, 'shots'>)
    return production.shots.flatMap(({ layers, begin = {} }) =>
      layers.flatMap((each) => {
        const told = each.kind === kind ? layer.data.safeParse(toldTo(each)) : undefined
        return told?.success ? [{ name: each.name ?? each.kind, data: told.data, begin }] : []
      }),
    )
  }

  /** Whatever a drawing of any preview is made from: the engine, every package, the film's choices and versions. */
  private async shared(hashes: FileHashes): Promise<string> {
    const packages = await Promise.all(
      this.project.packages.map(async ({ name, version, folder }) => [name, version, await hashes.folder(folder)]),
    )
    const own = await hashes.folder(join(this.film.path, 'code'))
    const versions = await hashes.file(join(this.root, 'package-lock.json')).catch(() => 'no lockfile')
    return hashOfData([packages, own, versions, await new GalleryFolder(this.film, []).choices()])
  }

  private async read(): Promise<Made> {
    const text = await readFile(this.made, 'utf8').catch(() => undefined)
    const parsed = text === undefined ? undefined : MadeSchema.safeParse(JSON.parse(text))
    return parsed?.success ? parsed.data : { files: {}, previews: {} }
  }
}

/**
 * Draws through the film's own studio, all at once. One that cannot be made stops all of them: those that the refusal
 * names are set aside and the rest drawn together again, and where it names none, each is tried alone.
 */
export function drawWith(draw: (shots: readonly Shot[]) => Promise<ReadonlyMap<string, Picture>>): DrawPreviews {
  return async (previews) => {
    const results = new Map<string, Picture | Error>()
    const left = await drawTogether(draw, previews, results)
    for (const { id, shot } of left) {
      try {
        for (const [drawn, picture] of await draw([shot])) results.set(drawn, picture)
      } catch (error) {
        results.set(id, new Error(messageOf(error)))
      }
    }
    return results
  }
}

/** Draws them together, setting aside each that a refusal names. Gives back those that must be tried alone. */
async function drawTogether(
  draw: (shots: readonly Shot[]) => Promise<ReadonlyMap<string, Picture>>,
  previews: readonly Preview[],
  results: Map<string, Picture | Error>,
): Promise<readonly Preview[]> {
  let left = [...previews]
  while (left.length > 0) {
    try {
      for (const [id, picture] of await draw(left.map(({ shot }) => shot))) results.set(id, picture)
      return []
    } catch (error) {
      const named = namedIn(messageOf(error), left)
      if (named.size === 0) return left
      for (const [id, why] of named) results.set(id, new Error(why.join('\n')))
      left = left.filter(({ id }) => !named.has(id))
    }
  }
  return []
}

/** What a refusal says about each of these, by the shot it names. */
function namedIn(message: string, previews: readonly Preview[]): Map<string, string[]> {
  const ids = new Set(previews.map(({ id }) => id))
  const named = new Map<string, string[]>()
  for (const line of message.split('\n')) {
    const [, id, why] = NAMED.exec(line) ?? []
    if (id && why && ids.has(id)) named.set(id, [...(named.get(id) ?? []), why])
  }
  return named
}

/** Every combination of the options a film may still choose, and the whole, or each part where there is no whole. */
export function subjectsOf(resource: Resource, catalogue: Catalogue): Subject[] {
  const shape = (isDressed(resource) ? catalogue.find(resource.definition.from) : resource)?.definition
  // A dressed one dresses nothing that is dressed, so this is only for a library that is broken.
  if (!shape || 'from' in shape) return []
  const settled = isDressed(resource) ? (resource.definition.options ?? {}) : {}
  const open = Object.entries(shape.options ?? {}).filter(([name]) => !(name in settled))
  let choices: Record<string, string>[] = [{}]
  for (const [name, { values }] of open) {
    choices = choices.flatMap((chosen) => values.map((value) => ({ ...chosen, [name]: value })))
  }
  const parts = WHOLE in shape.parts ? [WHOLE] : Object.keys(shape.parts)
  return choices.flatMap((options) => parts.map((part) => ({ resource: resource.id, options, part })))
}

/**
 * Hashes of files, remembered by when each was written, which file it is and its size, so that a library of thousands
 * is not read again to find that nothing changed.
 */
class FileHashes {
  readonly known: Made['files'] = {}

  constructor(private readonly before: Made['files']) {}

  async file(path: string): Promise<string> {
    const { mtimeNs, ino, size } = await stat(path, { bigint: true })
    const written = `${mtimeNs} ${ino} ${size}`
    const [was, hash] = this.before[path] ?? []
    const now =
      was === written && hash
        ? hash
        : createHash('sha256')
            .update(await readFile(path))
            .digest('hex')
    this.known[path] = [written, now]
    return now
  }

  /** Each file under a folder, by its path in it. Nothing, where there is no folder. */
  async folder(folder: string): Promise<[string, string][]> {
    const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => [])
    const files = entries
      .filter((entry) => entry.isFile())
      .map(({ parentPath, name }) => join(parentPath, name))
      .filter(
        (path) =>
          !relative(folder, path)
            .split('/')
            .some((part) => NOT_DRAWN_FROM.has(part)),
      )
      .sort()
    return Promise.all(files.map(async (path) => [relative(folder, path), await this.file(path)] as [string, string]))
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function ownerOf(id: string): string {
  return id.split('/')[0] ?? ''
}

async function exists(path: string): Promise<boolean> {
  return (await stat(path).catch(() => undefined)) !== undefined
}

interface Shown {
  readonly ids: readonly string[]
  readonly previews: readonly Preview[]
  readonly made: Made['previews']
  readonly catalogue: Catalogue
  /** Resources that cannot be read, and why. */
  readonly wrong: readonly string[]
}

function pageOf(film: string, { profile, format }: Project, { ids, previews, made, catalogue, wrong }: Shown): string {
  // Each picture as the film's own frame is, so that nothing is cut off.
  const frame = `aspect-ratio: ${format.width} / ${format.height};`
  const byResource = Map.groupBy(previews, ({ resource }) => resource)
  const sections = Map.groupBy(ids, ownerOf)
  const card = (id: string) => {
    const resource = catalogue.find(id)
    const { summary = '', tags = [] } = resource?.definition ?? {}
    const pictures = (byResource.get(id) ?? []).map(({ id: shot, options, part }) => {
      const { picture = null, why = ['never drawn'] } = made[shot] ?? {}
      const told = [...Object.entries(options).map(([name, value]) => `${name} ${value}`), part].join(' · ')
      const said = why.map((each) => `<p class="${picture ? 'note' : 'why'}">${escaped(each)}</p>`).join('')
      const caption = `<figcaption>${escaped(told)}</figcaption>`
      const image = `<img loading="lazy" decoding="async" src="${escaped(picture ?? '')}" alt="${escaped(`${id}, ${told}`)}">`
      const shown = picture
        ? `<a href="${escaped(picture)}">${image}</a>${caption}${said}`
        : `<div class="missing">${said}</div>${caption}`
      return `<figure>${shown}</figure>`
    })
    if (pictures.length === 0)
      pictures.push('<div class="bare"><p class="why">It has no part to point a camera at.</p></div>')
    const tagged = tags.length > 0 ? `<p class="tags">${tags.map(escaped).join(', ')}</p>` : ''
    return `<article><h3>${escaped(id)}</h3><p>${escaped(summary)}</p>${tagged}<div class="row">${pictures.join('')}</div></article>`
  }
  const body = [...sections].map(
    ([owner, ids]) => `<section><h2>${escaped(owner)}</h2>${ids.map(card).join('')}</section>`,
  )
  const broken =
    wrong.length > 0
      ? `<section><h2>Cannot be read</h2><ul>${wrong.map((each) => `<li>${escaped(each)}</li>`).join('')}</ul></section>`
      : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaped(`${film} in ${profile.id}: every resource`)}</title>
<style>
/* The browser's own colours: the engine has no taste, and the page follows light and dark as the computer does. */
:root { color-scheme: light dark; }
body { margin: 0; padding: 24px; font: 15px/1.45 system-ui, sans-serif; background: Canvas; color: CanvasText; }
h1 { font-size: 22px; margin: 0 0 4px; }
h2 { font-size: 18px; margin: 32px 0 8px; border-bottom: 1px solid GrayText; padding-bottom: 4px; }
h3 { font-size: 15px; margin: 18px 0 2px; font-family: ui-monospace, monospace; }
p { margin: 0 0 6px; }
.tags, figcaption { font-size: 12px; color: GrayText; }
.row { display: flex; flex-wrap: wrap; gap: 10px; }
figure { margin: 0; width: 180px; }
img { width: 180px; ${frame} object-fit: contain; display: block; border: 1px solid GrayText; }
figcaption { margin-top: 3px; }
.missing, .bare { width: 180px; ${frame} padding: 8px; box-sizing: border-box; overflow: auto; border: 1px dashed GrayText; }
.why { font-size: 12px; font-style: italic; }
.note { font-size: 12px; margin-top: 4px; background: Mark; color: MarkText; padding: 2px 4px; }
</style>
</head>
<body>
<h1>${escaped(film)}: every resource it may use, in ${escaped(profile.id)}</h1>
<p>${previews.length} pictures, each drawn again only when something it is made from changes. Open one to see it at full size.</p>
${broken}
${body.join('\n')}
</body>
</html>
`
}

function escaped(text: string): string {
  return text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`)
}
