import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const IMPORT = /^[ \t]*(?:from[ \t]+([.\w]+)[ \t]+import[ \t]+([^\n#(]+|\([^)]*\))|import[ \t]+([\w., \t]+))/gm

/** Follows Python imports, so a shot's cache key covers exactly the code that can change it. */
export class SourceGraph {
  constructor(private readonly roots: readonly string[]) {}

  /** Every file reached from these modules, sorted. Blender's own and standard modules are not ours to track. */
  async filesFor(modules: readonly string[]): Promise<string[]> {
    const found = new Map<string, string>()
    const waiting = [...modules]
    for (let name = waiting.pop(); name !== undefined; name = waiting.pop()) {
      if (found.has(name)) continue
      const source = await this.locate(name)
      if (!source) continue
      found.set(name, source.file)
      const parent = name.split('.').slice(0, -1).join('.')
      if (parent) waiting.push(parent)
      const home = source.isPackage ? name : parent
      for (const [, from, names, plain] of source.text.matchAll(IMPORT)) {
        if (plain) waiting.push(...listed(plain))
        if (from) {
          const base = absolute(from, home)
          waiting.push(base, ...listed(names ?? '').map((item) => `${base}.${item}`))
        }
      }
    }
    return [...new Set(found.values())].sort()
  }

  async fileOf(module: string): Promise<string> {
    const source = await this.locate(module)
    if (!source) throw new Error(`no Python module "${module}"`)
    return source.file
  }

  private async locate(name: string): Promise<{ file: string; text: string; isPackage: boolean } | null> {
    for (const root of this.roots) {
      const path = join(root, ...name.split('.'))
      for (const [file, isPackage] of [[`${path}.py`, false], [join(path, '__init__.py'), true]] as const) {
        const text = await readFile(file, 'utf8').catch(() => null)
        if (text !== null) return { file, text, isPackage }
      }
    }
    return null
  }
}

function listed(names: string): string[] {
  return names.replace(/[()]/g, '').split(',').map((item) => item.trim().split(/\s+/)[0] ?? '').filter(Boolean)
}

function absolute(from: string, home: string): string {
  const dots = /^\.*/.exec(from)?.[0].length ?? 0
  if (dots === 0) return from
  const base = home.split('.').slice(0, home.split('.').length - (dots - 1))
  return [...base, from.slice(dots)].filter(Boolean).join('.')
}

export function besideModule(moduleFile: string, dataFile: string): string {
  return join(dirname(moduleFile), dataFile)
}
