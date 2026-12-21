import { isAbsolute, join } from 'node:path'
import { runTool } from '../spawn'
import type { Env, Platform } from './types'

/** The XDG rule: a variable counts only when it holds an absolute path. */
const xdg = (env: Env, name: string, fallback: string) => {
  const told = env[name]
  return join(told && isAbsolute(told) ? told : join(env.HOME ?? '', fallback), 'wonderframe')
}

export const linux: Platform = {
  dirs(env) {
    return {
      config: xdg(env, 'XDG_CONFIG_HOME', '.config'),
      state: xdg(env, 'XDG_STATE_HOME', '.local/state'),
      cache: xdg(env, 'XDG_CACHE_HOME', '.cache'),
    }
  },
  open(path) {
    runTool('xdg-open', [path])
  },
}
