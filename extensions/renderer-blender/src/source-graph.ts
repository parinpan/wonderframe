import { join, sep } from 'node:path'

/** `from x import a, b` in either form, or `import x, y`. */
const IMPORT = /^[ \t]*(?:from[ \t]+([.\w]+)[ \t]+import[ \t]+([^\n#(]+|\([^)]*\))|import[ \t]+([\w., \t]+))/gm

/** Python belonging to a resource: `assets.<owner>.<resource>.<file>`, however the folders are spelled. */
const ASSETS = 'assets'
const PARTS_OF_PACKAGE = 3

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
    /** The folder that each owner keeps its resources in, by the owner's name. */
    private readonly owners: ReadonlyMap<string, string>,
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

  /** The folder of every resource that these files belong to, by the name Python imports it by. */
  packagesOf(files: readonly string[]): Record<string, string> {
    const packages: Record<string, string> = {}
    for (const [owner, folder] of this.owners) {
      for (const file of files.filter((each) => each.startsWith(`${folder}${sep}`))) {
        const [resource = ''] = file.slice(folder.length + 1).split(sep)
        packages[packageOf(`${owner}/${resource}`)] = join(folder, resource)
      }
    }
    return packages
  }

  private async locate(name: string): Promise<PythonModule | undefined> {
    for (const path of this.placesOf(name)) {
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

  private placesOf(name: string): string[] {
    const parts = name.split('.')
    if (parts[0] !== ASSETS) return name === '' ? [] : this.roots.map((root) => join(root, ...parts))
    const [, owner = '', resource = '', ...rest] = parts
    const [folder] = [...this.owners].flatMap(([known, its]) => (inPython(known) === owner ? [its] : []))
    return folder === undefined || parts.length <= PARTS_OF_PACKAGE
      ? []
      : [join(folder, resource.replaceAll('_', '-'), ...rest)]
  }
}

/** The name that Python imports a resource by. */
export function packageOf(id: string): string {
  return [ASSETS, ...id.split('/').map(inPython)].join('.')
}

function inPython(name: string): string {
  return name.replaceAll('-', '_')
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
