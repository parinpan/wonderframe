import { existsSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { WfError } from '@wf/core'
import { type Dirs, type Env, platform } from './platform'

/** The path with every existing part resolved, so that a link cannot hide where it leads. */
export function realish(path: string): string {
  const full = resolve(path)
  if (existsSync(full)) return realpathSync(full)
  const parent = dirname(full)
  return parent === full ? full : join(realish(parent), basename(full))
}

export function workTreeOf(path: string): string | undefined {
  for (let dir = realish(path); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return dir
    if (dirname(dir) === dir) return undefined
  }
}

export function refuseInWorkTree(path: string, what: string): void {
  const tree = workTreeOf(path)
  if (tree) throw new WfError('WF-E-PATH-REFUSED', `${what} ${path} is inside the Git work tree ${tree}`)
}

/**
 * The per-user folders. `WF_HOME` moves state and cache only. Credentials and keys stay in the standard folder, or in
 * a validation folder named `wf-validation-*\/config`, both of which the agent's settings forbid reading.
 */
export function userDirs(env: Env): Dirs {
  const standard = platform().dirs(env)
  const home = env.WF_HOME
  const dirs = {
    config: env.WF_CONFIG_DIR ?? standard.config,
    state: home ? join(home, 'state') : standard.state,
    cache: home ? join(home, 'cache') : standard.cache,
  }
  if (env.WF_CONFIG_DIR && !/\/wf-validation-[^/]+\/config$/.test(realish(env.WF_CONFIG_DIR))) {
    throw new WfError('WF-E-PATH-REFUSED', 'WF_CONFIG_DIR must be a folder named wf-validation-*/config')
  }
  for (const [name, dir] of Object.entries(dirs)) {
    if (!isAbsolute(dir)) throw new WfError('WF-E-PATH-REFUSED', `the ${name} folder "${dir}" is not absolute`)
    refuseInWorkTree(dir, `the ${name} folder`)
  }
  return dirs
}
