import type { ProviderRead } from '@wf/core'
import type { Env } from './platform'

export interface Io {
  readonly isTTY: boolean
  out(line: string): void
  ask(question: string): Promise<string>
}

export interface ProviderModule {
  readonly service: string
  readonly keyVariable: string
  createProvider(key: string): ProviderRead
}

export interface Context {
  /** The repository. */
  readonly root: string
  readonly env: Env
  readonly io: Io
  readonly now: () => Date
  readonly provider: () => Promise<ProviderModule>
}

/** What a verb is given. Only `read` commands and above have a way to reach the provider. */
export interface Invocation {
  readonly args: readonly string[]
  readonly options: Readonly<Record<string, string | true>>
  /** Without the provider: a verb has only what its class is given below. */
  readonly context: Omit<Context, 'provider'>
  /** The name of the provider's key variable, for commands that may read. */
  readonly keyVariable?: () => Promise<string>
  /** Undefined for offline commands; resolves to undefined when no key is stored. */
  readonly provider?: () => Promise<ProviderRead | undefined>
}

export type Verb = (invocation: Invocation) => Promise<void>
