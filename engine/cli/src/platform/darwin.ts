import { join } from 'node:path'
import { openWith } from '../spawn'
import type { Platform } from './types'

export const darwin: Platform = {
  dirs(env) {
    const home = env.HOME ?? ''
    const config = join(home, 'Library/Application Support/wonderframe')
    return { config, state: join(config, 'state'), cache: join(home, 'Library/Caches/wonderframe') }
  },
  open(path) {
    openWith('open', path)
  },
}
