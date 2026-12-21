import { WfError } from '@wf/core'
import { darwin } from './darwin'
import { linux } from './linux'
import type { Platform } from './types'

export type { Dirs, Env, Platform } from './types'

export function platform(): Platform {
  if (process.platform === 'darwin') return darwin
  if (process.platform === 'linux') return linux
  throw new WfError('WF-E-UNSUPPORTED', `${process.platform} is not supported; use macOS, Linux or WSL`)
}
