import { dirname, join } from 'node:path'
import { madeOf, type ResourceDefinition } from '@wonderframe/core'
import type { Layer, Package, TextFile } from './repository'

/*
 * The architecture, as functions that name whatever breaks it. They take plain data,
 * so each can be shown to fail as well as to pass.
 */

const MAY_USE: Readonly<Record<Layer, readonly Layer[]>> = {
  engine: ['engine'],
  extensions: ['engine'],
  profiles: ['engine', 'extensions'],
  projects: ['engine', 'extensions', 'profiles'],
}

/** A pack may build on other packs, and on what its resources are drawn with or its pictures are played in. */
const PACK_MAY_USE = ['pack', 'renderer', 'compositor']

/** Dependencies that point up, sideways where they may not, or at nothing. */
export function forbiddenDependencies(packages: readonly Package[]): string[] {
  const byName = new Map(packages.map((each) => [each.name, each]))
  return packages.flatMap(({ name, layer, folder, dependencies }) =>
    dependencies
      .filter((dependency) => dependency.startsWith('@wonderframe/'))
      .filter((dependency) => {
        const target = byName.get(dependency)
        return !(target && (MAY_USE[layer].includes(target.layer) || mayPackUse(folder, target)))
      })
      .map((dependency) => `${name} may not depend on ${dependency}`),
  )
}

function mayPackUse(folder: string, { layer, folder: target }: Package): boolean {
  return layer === 'extensions' && kindOf(folder) === 'pack' && PACK_MAY_USE.includes(kindOf(target))
}

function kindOf(extension: string): string {
  return extension.split('-')[0] ?? ''
}

/** Packages that end up depending on themselves. */
export function loops(packages: readonly Package[]): string[] {
  const byName = new Map(packages.map((each) => [each.name, each]))
  const leadsBack = (start: string, name: string, seen: Set<string>): boolean =>
    (byName.get(name)?.dependencies ?? []).some((next) => {
      if (next === start) return true
      if (seen.has(next)) return false
      seen.add(next)
      return leadsBack(start, next, seen)
    })
  return packages.map(({ name }) => name).filter((name) => leadsBack(name, name, new Set()))
}

/** Relative imports that leave the package they are in, and so escape the manifest. */
export function escapingImports(files: readonly TextFile[]): string[] {
  return files.flatMap(({ path, text }) => {
    // engine/core/src/a.ts sits two folders inside its package's parent, so its package is the first two parts.
    const depthInPackage = path.split('/').length - 'layer/package/file'.split('/').length
    return [...text.matchAll(/from '((?:\.\.\/)+)[^']*'/g)]
      .filter(([, climb = '']) => climb.length / '../'.length > depthInPackage)
      .map(([statement]) => `${path}: ${statement}`)
  })
}

/** What may be called in the engine by what only plays its values: names, and ways to read. None decides a picture. */
const HELPERS = ['plateName', 'SurveySchema', 'STAGE', 'stagePlanOf', 'partOf', 'lookUp', 'NameSchema']
const ENGINE = /^.*@wonderframe\/(core|standard).*$/gm
const TYPES_ONLY = /^(import|export) type /
const NAMED_IMPORT = /^import \{([^}]*)\} from '@wonderframe\/(?:core|standard)'$/

/**
 * Engine code called by what only draws. A change to it could alter a film that its lock says is the same.
 * Any other way of reaching the engine, such as importing all of it under one name, counts as calling everything.
 */
export function thinkingWhileDrawing(files: readonly TextFile[]): string[] {
  return files.flatMap(({ path, text }) => {
    const joined = text.replace(/\{[^{}]*\}/g, (names) => names.replace(/\s+/g, ' '))
    const guilty = (joined.match(ENGINE) ?? [])
      .filter((statement) => !TYPES_ONLY.test(statement))
      .filter((statement) => {
        const names = NAMED_IMPORT.exec(statement)?.[1]
          ?.split(',')
          .map((name) => name.trim())
        return !names?.every((name) => name === '' || name.startsWith('type ') || HELPERS.includes(name))
      })
    return guilty.map((statement) => `${path}: ${statement}`)
  })
}

/**
 * What only draws may not borrow from a verb or a curve either. Those may think, because they have finished before
 * anything is drawn.
 */
export function borrowedMovements(drawing: readonly TextFile[], movements: readonly string[]): string[] {
  const names = movements.map((path) => path.replace(/\.tsx?$/, ''))
  return drawing.flatMap(({ path, text }) =>
    [...text.matchAll(/(?:from|import\()\s*['"](\.[^'"]*)['"]/g)]
      .map(([, near = '']) => join(dirname(path), near).replace(/\.tsx?$/, ''))
      .filter((file) => names.includes(file))
      .map((file) => `${path} borrows from ${file}`),
  )
}

/**
 * Python of ours that a resource or a look may not import. A resource may use the renderer's engine, itself, its
 * owner's other resources and those of packs its owner declares, never a look. Nor may a check of one use more than
 * that. A look may use the engine and itself.
 */
export function foreignPython(files: readonly TextFile[], packages: readonly Package[]): string[] {
  return files.flatMap(({ path, text }) => {
    const [layer = '', folder = '', inside] = path.split('/')
    const { dependencies = [] } = packages.find((each) => each.layer === layer && each.folder === folder) ?? {}
    const owners = [folder, ...dependencies.map((name) => name.replace('@wonderframe/', ''))].map(ownerOf)
    const isAboutThings = inside === 'resources' || inside === 'test'
    const mayUse = isAboutThings ? ['engine', ...owners.map((owner) => `assets.${owner}`)] : ['engine', 'look']
    return [...text.matchAll(/^[ \t]*(?:from|import)[ \t]+([\w.]+)/gm)]
      .map(([, module = '']) => module)
      .filter((module) => /^(engine|look|assets)\b/.test(module))
      .filter((module) => !mayUse.some((name) => module === name || module.startsWith(`${name}.`)))
      .map((module) => `${path} imports ${module}`)
  })
}

/**
 * A resource's Python that imports another resource that its `resource.json` does not name. What a resource is made
 * from is what decides which pictures an edit makes old, so it must be said.
 * `definitions` holds each resource's definition by its folder, such as `extensions/pack-tea/resources/pot`.
 */
export function undeclaredResources(
  files: readonly TextFile[],
  definitions: ReadonlyMap<string, ResourceDefinition>,
): string[] {
  const idOf = (folder: string) => {
    const [, owner = '', , name = ''] = folder.split('/')
    return `${owner.replace(/^(pack|profile)-/, '')}/${name}`
  }
  const modules = [...definitions.keys()].map((folder) => {
    const id = idOf(folder)
    return { id, module: `assets.${id.replace('/', '.').replaceAll('-', '_')}` }
  })
  return files.flatMap(({ path, text }) => {
    const folder = path.split('/').slice(0, 4).join('/')
    const definition = definitions.get(folder)
    if (!definition) return []
    const own = idOf(folder)
    const declared = new Set([own, ...madeOf({ id: own, folder, definition })])
    return [...text.matchAll(/^[ \t]*(?:from|import)[ \t]+([\w.]+)/gm)].flatMap(([, imported = '']) => {
      const found = modules.find(({ module }) => imported === module || imported.startsWith(`${module}.`))
      return found && !declared.has(found.id) ? [`${path} imports ${found.id}, which ${own} does not name`] : []
    })
  })
}

/** How Python spells the owner of resources. */
function ownerOf(folder: string): string {
  return folder.replace(/^(pack|profile)-/, '').replaceAll('-', '_')
}

/**
 * Names that only a project or a profile may use: its folder's name and the keywords in its manifest.
 * A profile with an everyday word for a name is caught by its package name alone.
 */
export function ownedNames(packages: readonly Package[]): string[] {
  return packages
    .filter(({ layer }) => layer === 'projects' || layer === 'profiles')
    .flatMap(({ layer, folder, name, keywords }) => {
      const isEverydayWord = layer === 'profiles' && !folder.includes('-')
      return [name.replace('@wonderframe/', ''), ...(isEverydayWord ? [] : [folder]), ...keywords]
    })
}

/** Words that a pack may say, whoever else they belong to: what its resources and their parts are called. */
export interface OwnWords {
  /** Such as `extensions/pack-tea`. */
  readonly pack: string
  readonly words: readonly string[]
}

/** Where a name is used, however it is spelled: `night-workshop`, `night_workshop`, `nightWorkshop`. */
export function mentions(
  files: readonly TextFile[],
  names: readonly string[],
  allowed: readonly OwnWords[] = [],
): string[] {
  const spell = (name: string) => name.toLowerCase().replace(/[_ ]/g, '-')
  const isOwn = (path: string, name: string) =>
    allowed.some(({ pack, words }) => path.startsWith(`${pack}/`) && words.includes(spell(name)))
  const spellings = names.map((name) => ({
    name,
    pattern: new RegExp(`(?<![a-z])${name.split(/[-_ ]/).join('[-_ ]?')}s?(?![a-z])`, 'i'),
  }))
  return files.flatMap(({ path, text }) =>
    spellings
      .filter(({ name, pattern }) => pattern.test(text) && !isOwn(path, name))
      .map(({ name }) => `${path} mentions "${name}"`),
  )
}

/** Colours typed into places that may not have taste. */
export function colours(files: readonly TextFile[]): string[] {
  return files.filter(({ text }) => /#[0-9a-f]{6}\b|\brgba?\(/i.test(text)).map(({ path }) => path)
}

const QUOTES_OF_PYTHON = /"""(?:.|\n)*?"""|#.*/g
/** What arithmetic needs: nothing, one, a pair, the middle, and the whole or half of it in percent. */
const PLAIN_NUMBERS = new Set([0, 0.5, 1, 2, 50, 100])

/**
 * Numbers where only a table of values, a profile or a resource may have one. One inside quotes counts too, because
 * styles are written there.
 */
export function bareNumbers(files: readonly TextFile[]): string[] {
  return files.flatMap(({ path, text }) => {
    const code = path.endsWith('.py') ? text.replace(QUOTES_OF_PYTHON, '') : withoutComments(text)
    const found = [...code.matchAll(/(?<![\w.#$])(?:\d[\d_]*)?\.?\d+(?:e[+-]?\d+)?(?=[^\w.]|px|em|%|$)/gi)]
      .map(([number]) => number)
      .filter((number) => !PLAIN_NUMBERS.has(Number(number.replaceAll('_', ''))))
    return found.map((number) => `${path} has ${number}`)
  })
}

/** Numbers in a table of values that stand under neither kind. Whether a reason is a good one is for a person to say. */
export function numbersWithoutKind(files: readonly TextFile[]): string[] {
  const sorted = /^class (Technical|Tuning):\n(?:(?: {4}.*)?\n)*/gm
  return bareNumbers(files.map(({ path, text }) => ({ path, text: text.replace(sorted, '') })))
}

/** Resources that decide how a surface looks, rather than what it is for. */
export function styledResources(files: readonly TextFile[]): string[] {
  return files.filter(({ text }) => /srgb|#[0-9a-f]{6}\b|palette|ShaderNode/i.test(text)).map(({ path }) => path)
}

/** A film is data. Only its own resources, verbs and curves are written in a programming language. */
export function codeInFilm(files: readonly TextFile[]): string[] {
  return files.map(({ path }) => path).filter((path) => !['resources', 'code'].includes(path.split('/')[2] ?? ''))
}

/** What a verb, a curve or a kind of layer may be made of. */
const FOR_MOVEMENT = /^(@wonderframe\/(core|standard)|zod)$/
/** And what may draw a frame. Remotion gives a component its frame, and nothing else that changes. */
const FOR_DRAWING =
  /^(@wonderframe\/(core|standard|compositor-remotion(\/kit)?)|react|remotion|@remotion\/media|@fontsource.*)$/
const OUTSIDE_WORLD =
  /\b(Math\.random|random|Intl|Date|performance|process|globalThis|fetch|setTimeout|setInterval|requestAnimationFrame|crypto|require|eval)\b|\bimport\(/
/** What outlives one frame, or moves by itself: React's memory, the page, its own animations, and a module's variables. */
const MEMORY =
  /\b(use(State|Reducer|Ref|Effect|LayoutEffect|SyncExternalStore)|window|document)\b|\b(animation|transition)\w*['"]?\s*:|@keyframes|^(let|var)\b/m

/** Verbs, curves and kinds of layer that look at more than their frame: a file, a clock, dice or the network. */
export function reachingMovements(files: readonly TextFile[]): string[] {
  return reaching(files, FOR_MOVEMENT)
}

/** The same, for whatever draws a frame in a compositor. */
export function reachingPictures(files: readonly TextFile[]): string[] {
  return reaching(files, FOR_DRAWING)
}

/** Whatever draws one frame and could know of another. Proof 8 catches what this misses. */
export function rememberingPictures(files: readonly TextFile[]): string[] {
  return files.flatMap(({ path, text }) => {
    const found = MEMORY.exec(withoutComments(text))?.[0].trim()
    return found ? [`${path} remembers with ${found}`] : []
  })
}

/** Text in quotes is kept, so that an address in one does not look like a comment. */
function withoutComments(text: string): string {
  const quotedOrComment = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\/\*(?:.|\n)*?\*\/|\/\/.*/g
  return text.replace(quotedOrComment, (found) => (found.startsWith('/') ? '' : found))
}

function reaching(files: readonly TextFile[], allowed: RegExp): string[] {
  return files.flatMap(({ path, text }) => {
    const code = withoutComments(text)
    const imports = [...code.matchAll(/\bfrom ['"]([^'"]+)['"]|^import ['"]([^'"]+)['"]/gm)].map(
      ([, from, bare]) => from ?? bare ?? '',
    )
    const foreign = imports.filter((name) => !(name.startsWith('.') || allowed.test(name)))
    const reached = OUTSIDE_WORLD.exec(code)?.[0]
    return [...foreign, ...(reached ? [reached] : [])].map((name) => `${path} reaches for ${name}`)
  })
}

const LONGEST_INSTRUCTIONS = 1500

/**
 * What an agent is told about one film or look just because it read a file nearby. With many films open, rules would pile
 * up. So `CLAUDE.md` is short and says where the rest is, and skills are where only `wf explain` finds them.
 */
export function overheard(files: readonly TextFile[]): string[] {
  return files.flatMap(({ path, text }) => {
    if (/^(profiles|projects)\/[^/]+\/(.*\/)?\.claude\//.test(path)) return [`${path} loads by itself`]
    if (!/^(profiles|projects)\/[^/]+\/CLAUDE\.md$/.test(path)) return []
    return [
      ...(text.includes('npm run wf explain') ? [] : [`${path} does not say to run wf explain`]),
      ...(text.length > LONGEST_INSTRUCTIONS ? [`${path} is long; move what is not status or prohibition`] : []),
    ]
  })
}
