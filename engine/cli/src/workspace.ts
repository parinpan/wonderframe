import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../../..')

/** Where everything lives. Anything that can be made again is kept apart by project. */
export const workspace = {
  root: ROOT,
  projects: join(ROOT, 'projects'),
  cacheOf: (projectId: string) => join(ROOT, '.wonderframe', projectId),
  outputOf: (projectId: string) => join(ROOT, 'out', projectId),
} as const
