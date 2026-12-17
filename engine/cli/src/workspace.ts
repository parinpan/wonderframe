import { join, resolve } from 'node:path'

/** Where everything lives. Anything that can be made again is kept apart by project. */
export class Workspace {
  readonly projects: string

  constructor(readonly root: string) {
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
