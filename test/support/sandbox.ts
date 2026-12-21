/** A disposable repository-like root, per-user folders inside it, and a scripted person at a terminal. */
import { join, resolve } from 'node:path'
import type { ProviderRead } from '@wf/core'
import { type Context, type ProviderModule, run } from '../../engine/cli/src/dispatch'
import { copyInto, makeDir, makeRoot, type Root } from './workdir'

export const REPO = resolve(import.meta.dirname, '../..')

export interface Sandbox {
  root: Root
  repo: string
  env: Record<string, string>
  config: string
  output: string[]
  asked: string[]
  wf(argv: string[], options?: Partial<Terminal>): Promise<number>
}

export interface Terminal {
  isTTY: boolean
  answer: string
  provider: ProviderRead
  env: Record<string, string>
  now: Date
}

export function sandbox(label: string): Sandbox {
  const root = makeRoot(label)
  const repo = makeDir(root, join(root.dir, 'repo'))
  makeDir(root, join(repo, 'test'))
  copyInto(root, join(REPO, 'test/fixtures'), join(repo, 'test/fixtures'))
  makeDir(root, join(repo, '.claude'))
  copyInto(root, join(REPO, '.claude/settings.json'), join(repo, '.claude/settings.json'))
  const validation = makeDir(root, join(root.dir, 'wf-validation-test'))
  const config = join(validation, 'config')
  const env = { HOME: root.dir, WF_CONFIG_DIR: config, WF_HOME: join(root.dir, 'wf-home'), WF_FIXTURES: '1' }
  const output: string[] = []
  const asked: string[] = []
  const wf: Sandbox['wf'] = (argv, options = {}) => {
    const module: ProviderModule = {
      service: 'fake',
      keyVariable: 'FAKE_API_KEY',
      createProvider: () => {
        if (!options.provider) throw new Error('no fake provider was given')
        return options.provider
      },
    }
    const context: Context = {
      root: repo,
      env: { ...env, ...options.env },
      now: () => options.now ?? new Date('2026-12-21T10:00:00Z'),
      provider: async () => module,
      io: {
        isTTY: options.isTTY ?? false,
        out: (line) => output.push(line),
        ask: async (question) => {
          asked.push(question)
          return options.answer ?? ''
        },
      },
    }
    return run(argv, context)
  }
  return { root, repo, env, config, output, asked, wf }
}
