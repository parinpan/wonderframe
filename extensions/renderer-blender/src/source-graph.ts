import { dirname, join } from 'node:path'

/** `from x import a, b` in either form, or `import x, y`. */
const IMPORT = /^[ \t]*(?:from[ \t]+([.\w]+)[ \t]+import[ \t]+([^\n#(]+|\([^)]*\))|import[ \t]+([\w., \t]+))/gm

interface PythonModule {
  readonly name: string
  readonly file: string
  readonly text: string
  readonly isPackage: boolean
}

/** Follows Python imports, so a shot's cache key covers exactly the code that can change it. */
export class SourceGraph {
  constructor(
    private readonly roots: readonly string[],
    /** Nothing, if there is no such file. */
    private readonly read: (file: string) => Promise<string | undefined>,
  ) {}

  /** Every file reached from these modules, sorted. Blender's own and standard modules are not ours to track. */
  async filesFor(modules: readonly string[]): Promise<string[]> {
    const files = new Set<string>()
    const visited = new Set<string>()
    const waiting = [...modules]
    for (let name = waiting.pop(); name !== undefined; name = waiting.pop()) {
      if (visited.has(name)) continue
      visited.add(name)
      const module = await this.locate(name)
      if (!module) continue
      files.add(module.file)
      waiting.push(parentOf(name), ...importsOf(module))
    }
    return [...files].sort()
  }

  /** A file that sits next to a module, such as a map it reads. */
  async besideModule(name: string, file: string): Promise<string> {
    const module = await this.locate(name)
    if (!module) throw new Error(`no Python module "${name}"`)
    return join(dirname(module.file), file)
  }

  private async locate(name: string): Promise<PythonModule | undefined> {
    if (name === '') return undefined
    for (const root of this.roots) {
      const path = join(root, ...name.split('.'))
      const candidates = [
        { file: `${path}.py`, isPackage: false },
        { file: join(path, '__init__.py'), isPackage: true },
      ]
      for (const { file, isPackage } of candidates) {
        const text = await this.read(file)
        if (text !== undefined) return { name, file, text, isPackage }
      }
    }
    return undefined
  }
}

function importsOf({ name, text, isPackage }: PythonModule): string[] {
  const home = isPackage ? name : parentOf(name)
  return [...text.matchAll(IMPORT)].flatMap(([, from, names = '', plain]) => {
    if (from === undefined) return listed(plain ?? '')
    const base = absolute(from, home)
    return [base, ...listed(names).map((item) => `${base}.${item}`)]
  })
}

/** `(a as b, c)` names `a` and `c`. */
function listed(names: string): string[] {
  return names
    .replace(/[()]/g, '')
    .split(',')
    .map((item) => item.trim().split(/\s+/)[0] ?? '')
    .filter((name) => name !== '')
}

function absolute(from: string, home: string): string {
  const dots = from.length - from.replace(/^\.+/, '').length
  if (dots === 0) return from
  const levels = home.split('.')
  return [...levels.slice(0, levels.length - (dots - 1)), from.slice(dots)].filter((level) => level !== '').join('.')
}

function parentOf(name: string): string {
  return name.split('.').slice(0, -1).join('.')
}
