import { execFile } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import { ROOT } from '../../repository'

const run = promisify(execFile)
const NOT_COPIED = new Set(['node_modules', '__pycache__', '.ruff_cache', 'plates'])
const CONFIGURATION = ['package.json', 'tsconfig.json', 'vitest.config.ts', 'biome.json', 'ruff.toml']
const OURS = '@wonderframe'
const OUTPUT_LIMIT_BYTES = 10_000_000

/**
 * Part of the repository, alone in an empty folder. Third-party packages are linked, but of our own
 * packages only the copied ones can be found, so anything else it needs is missing.
 */
export class IsolatedCopy {
  private constructor(readonly path: string) {}

  /** `packages` are paths such as `engine/core`. */
  static async of(packages: readonly string[]): Promise<IsolatedCopy> {
    const path = await realpath(await mkdtemp(join(tmpdir(), 'wonderframe-alone-')))
    const modules = join(path, 'node_modules')
    await mkdir(join(modules, OURS), { recursive: true })
    for (const name of await readdir(join(ROOT, 'node_modules'))) {
      if (name !== OURS) await symlink(join(ROOT, 'node_modules', name), join(modules, name))
    }
    for (const name of CONFIGURATION) await cp(join(ROOT, name), join(path, name))
    for (const name of packages) {
      const copied = (from: string) => !NOT_COPIED.has(basename(from))
      await cp(join(ROOT, name), join(path, name), { recursive: true, filter: copied })
      const manifest: { name: string } = JSON.parse(await readFile(join(path, name, 'package.json'), 'utf8'))
      await symlink(join(path, name), join(modules, manifest.name))
    }
    return new IsolatedCopy(path)
  }

  /** Type-checks and tests it there. Returns what went wrong, or an empty string. */
  async check(): Promise<string> {
    const said = await Promise.all([this.typeCheck(), this.tool('vitest', ['run', '--passWithNoTests'])])
    return said.join('')
  }

  /** The same without the tests, for a mistake that the types give away. */
  typeCheck(): Promise<string> {
    return this.tool('tsc', ['--noEmit'])
  }

  remove(): Promise<void> {
    return rm(this.path, { recursive: true })
  }

  private async tool(name: string, args: readonly string[]): Promise<string> {
    const program = join(this.path, 'node_modules', '.bin', name)
    const env = { ...process.env, VITEST: '', NODE_ENV: '' }
    return run(program, args, { cwd: this.path, env, maxBuffer: OUTPUT_LIMIT_BYTES }).then(
      () => '',
      ({ stdout, stderr }: { stdout: string; stderr: string }) => `${name}:\n${stdout}${stderr}`,
    )
  }
}
