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

/** Dependencies that point up, sideways between extensions, profiles or projects, or at nothing. */
export function forbiddenDependencies(packages: readonly Package[]): string[] {
  const byName = new Map(packages.map((each) => [each.name, each]))
  return packages.flatMap(({ name, layer, dependencies }) =>
    dependencies
      .filter((dependency) => dependency.startsWith('@wonderframe/'))
      .filter((dependency) => {
        const target = byName.get(dependency)
        return !(target && MAY_USE[layer].includes(target.layer))
      })
      .map((dependency) => `${name} may not depend on ${dependency}`),
  )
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

/** What may be called in the engine by what only plays its values. None of it decides a picture. */
const HELPERS = ['plateName', 'SurveySchema', 'ResourceSchema', 'STAGE', 'stagePlanOf']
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

/** Python in an asset pack or a look that imports anything of ours besides the renderer's engine and itself. */
export function foreignPython(files: readonly TextFile[], ours: ReadonlySet<string>): string[] {
  return files.flatMap(({ path, text }) => {
    const parts = path.split('/')
    const own = parts[parts.indexOf('blender') + 1]
    return [...text.matchAll(/^[ \t]*(?:from|import)[ \t]+(\w+)/gm)]
      .map(([, module = '']) => module)
      .filter((module) => ours.has(module) && module !== own && module !== 'engine')
      .map((module) => `${path} imports ${module}`)
  })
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

/** Where a name is used, however it is spelled: `night-workshop`, `night_workshop`, `nightWorkshop`. */
export function mentions(files: readonly TextFile[], names: readonly string[]): string[] {
  const spellings = names.map((name) => ({
    name,
    pattern: new RegExp(`(?<![a-z])${name.split(/[-_ ]/).join('[-_ ]?')}s?(?![a-z])`, 'i'),
  }))
  return files.flatMap(({ path, text }) =>
    spellings.filter(({ pattern }) => pattern.test(text)).map(({ name }) => `${path} mentions "${name}"`),
  )
}

/** Colours typed into places that may not have taste. */
export function colours(files: readonly TextFile[]): string[] {
  return files.filter(({ text }) => /#[0-9a-f]{6}\b|\brgba?\(/i.test(text)).map(({ path }) => path)
}

/** Assets that decide how a surface looks, rather than what it is for. */
export function styledAssets(files: readonly TextFile[]): string[] {
  return files.filter(({ text }) => /srgb|#[0-9a-f]{6}\b|palette|ShaderNode/i.test(text)).map(({ path }) => path)
}

/** A film is data. Only its own assets, verbs and curves are written in a programming language. */
export function codeInFilm(files: readonly TextFile[]): string[] {
  return files.map(({ path }) => path).filter((path) => !['assets', 'code'].includes(path.split('/')[2] ?? ''))
}

/** What a verb, a curve or a kind of layer may be made of. */
const FOR_MOVEMENT = /^(@wonderframe\/(core|standard)|zod)$/
/** And what may draw a frame. Remotion gives a component its frame, and nothing else that changes. */
const FOR_DRAWING =
  /^(@wonderframe\/(core|standard|compositor-remotion(\/kit)?)|react|remotion|@remotion\/media|@fontsource.*)$/
const OUTSIDE_WORLD =
  /\b(Math\.random|random|Intl|Date|performance|process|globalThis|fetch|setTimeout|crypto|require|eval)\b|\bimport\(/

/** Verbs, curves and kinds of layer that look at more than their frame: a file, a clock, dice or the network. */
export function reachingMovements(files: readonly TextFile[]): string[] {
  return reaching(files, FOR_MOVEMENT)
}

/** The same, for whatever draws a frame in a compositor. */
export function reachingPictures(files: readonly TextFile[]): string[] {
  return reaching(files, FOR_DRAWING)
}

function reaching(files: readonly TextFile[], allowed: RegExp): string[] {
  return files.flatMap(({ path, text }) => {
    const code = text.replace(/\/\*(.|\n)*?\*\/|\/\/.*/g, '')
    const imports = [...code.matchAll(/\bfrom ['"]([^'"]+)['"]|^import ['"]([^'"]+)['"]/gm)].map(
      ([, from, bare]) => from ?? bare ?? '',
    )
    const foreign = imports.filter((name) => !(name.startsWith('.') || allowed.test(name)))
    const reached = OUTSIDE_WORLD.exec(code)?.[0]
    return [...foreign, ...(reached ? [reached] : [])].map((name) => `${path} reaches for ${name}`)
  })
}
