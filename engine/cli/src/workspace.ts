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

  cacheOf(projectId: string): string {
    return join(this.root, '.wonderframe', projectId)
  }

  outputOf(projectId: string): string {
    return join(this.root, 'out', projectId)
  }
}

export const workspace = new Workspace(resolve(import.meta.dirname, '../../..'))
