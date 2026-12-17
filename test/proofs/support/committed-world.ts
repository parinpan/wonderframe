import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readdir, readFile, readlink, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { promisify } from 'node:util'
import { sharedWorld, WORLD } from './shared-world'

const run = promisify(execFile)
const MODULES = 'node_modules'
const OURS = '@wonderframe'
/** A commit hook tells Git where to look, and it must look here. Nor do these commits belong to anybody. */
const ENVIRONMENT = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
const NOBODY = ['-c', 'user.name=Nobody', '-c', 'user.email=nobody@example.com', '-c', 'commit.gpgsign=false']

export const FILM = 'garden'

export interface Said {
  readonly code: number
  /** On either stream. */
  readonly text: string
}

/** A repository with an invented film, its profile, and an engine of its own that a test may edit and commit. */
export class CommittedWorld {
  private constructor(readonly root: string) {}

  /** The film has captions, a label that needs two lines, and no need for Blender. */
  static async open(): Promise<CommittedWorld> {
    const workspace = await sharedWorld('flat', [FILM])
    const { root } = workspace.where
    await workspace.rewrite(`projects/${FILM}/production.json`, (film: { shots: { beats: object[] }[] }) => {
      const label = { verb: 'annotate', target: 'box.coin', words: 'coin', side: 'below' }
      film.shots[0]?.beats.push({ cue: 'start', actions: [label] })
      return film
    })
    await workspace.plant(`projects/${FILM}`, {
      'words/en.json': {
        treasure: 'Look what is in it, under the lid, where nobody looked.',
        rest: 'Sit.',
        coin: 'A coin of old gold',
      },
    })
    const world = new CommittedWorld(root)
    await world.write('.gitignore', `${MODULES}\n.wonderframe\nout\n`)
    await world.git('init', '--quiet')
    await world.commit()
    return world
  }

  /** What somebody else would have who took one commit, with the same packages installed. */
  async cloneAt(commit: string): Promise<CommittedWorld> {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'wonderframe-clone-')))
    await this.git('clone', '--quiet', '--no-checkout', this.root, root)
    const clone = new CommittedWorld(root)
    await clone.git('checkout', '--quiet', commit)
    const [from, to] = [join(this.root, MODULES), join(root, MODULES)]
    await mkdir(join(to, OURS), { recursive: true })
    for (const name of await readdir(from)) {
      if (name !== OURS) await symlink(await readlink(join(from, name)), join(to, name))
    }
    for (const name of await readdir(join(from, OURS))) {
      const its = relative(this.root, await readlink(join(from, OURS, name)))
      await symlink(join(root, its), join(to, OURS, name))
    }
    return clone
  }

  async git(...args: string[]): Promise<string> {
    return (await run('git', ['-C', this.root, ...NOBODY, ...args], { env: ENVIRONMENT })).stdout.trim()
  }

  async commit(): Promise<void> {
    await this.git('add', '--all')
    await this.git('commit', '--quiet', '--allow-empty', '--no-verify', '--message', 'As it is')
  }

  /** Runs a command with the engine that is in there. `during` is told when it began. */
  async wf(args: readonly string[], during: () => Promise<unknown> = async () => undefined): Promise<Said> {
    const child = spawn(process.execPath, ['--import', 'tsx', 'engine/cli/src/cli.ts', ...args], {
      cwd: this.root,
      env: ENVIRONMENT,
    })
    const said: string[] = []
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (text: Buffer) => said.push(text.toString()))
    const closed = once(child, 'close')
    await Promise.race([during(), closed])
    const [code] = await closed
    return { code, text: said.join('') }
  }

  read(path: string): Promise<Buffer> {
    return readFile(join(this.root, path))
  }

  write(path: string, content: string | Uint8Array): Promise<void> {
    return writeFile(join(this.root, path), content)
  }

  async edit(path: string, from: string, to: string): Promise<void> {
    const text = (await this.read(path)).toString()
    if (text.split(from).length !== 2) throw new Error(`${path} does not say "${from}" exactly once`)
    await this.write(path, text.replace(from, to))
  }

  remove(): Promise<void> {
    return rm(this.root, { recursive: true })
  }
}

export { WORLD }
