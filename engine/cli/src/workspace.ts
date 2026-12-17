import { join, resolve } from 'node:path'

/** Where everything lives. Anything that can be made again is kept apart by project. */
export class Workspace {
  readonly engine: string
  readonly extensions: string
  readonly profiles: string
  readonly projects: string

  constructor(readonly root: string) {
    this.engine = join(root, 'engine')
    this.extensions = join(root, 'extensions')
    this.profiles = join(root, 'profiles')
    this.projects = join(root, 'projects')
  }

  /**
   * The folder that a film is in. Most are in `projects/`. A profile may have some of its own, to show and measure what
   * it has, and those are called `profile/film`.
   */
  shelfOf(id: string): { readonly folder: string; readonly name: string } {
    const [name = '', profile] = id.split('/').reverse()
    return { folder: profile === undefined ? this.projects : join(this.profiles, profile, 'films'), name }
  }

  cacheOf(projectId: string): string {
    return join(this.root, '.wonderframe', projectId)
  }

  outputOf(projectId: string): string {
    return join(this.root, 'out', projectId)
  }
}

export const workspace = new Workspace(resolve(import.meta.dirname, '../../..'))
