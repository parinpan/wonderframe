import { type ProviderRead, WfError } from '@wf/core'
import { COMMANDS, type CommandDecl } from './commands'
import type { Context, Invocation, Verb } from './context'
import { providerKey } from './credentials'
import { userDirs } from './paths'

export type { Context, Io, ProviderModule } from './context'

/** Verbs are loaded only when they run, so an offline command never loads anything that reaches out. */
const VERBS: Record<string, () => Promise<{ default: Verb }>> = {
  setup: () => import('./verbs/setup'),
  new: () => import('./verbs/new'),
  check: () => import('./verbs/check'),
  explain: () => import('./verbs/explain'),
  doctor: () => import('./verbs/doctor'),
  approve: () => import('./verbs/approve'),
}

/** Exactly the read methods, so that a read command cannot reach anything that changes a pod. */
export function readOnly(provider: ProviderRead): ProviderRead {
  return {
    id: provider.id,
    balance: () => provider.balance(),
    spendRate: () => provider.spendRate(),
    offers: (gpu, centres) => provider.offers(gpu, centres),
    deployReserveUsd: (price) => provider.deployReserveUsd(price),
    list: () => provider.list(),
    get: (id) => provider.get(id),
    registryCredential: (id) => provider.registryCredential(id),
    billed: (id) => provider.billed(id),
  }
}

function valueAfter(argv: readonly string[], at: number, word: string): string {
  const value = argv[at]
  if (value === undefined || value.startsWith('--')) throw new WfError('WF-E-USAGE', `${word} needs a value`)
  return value
}

function parse(argv: readonly string[], { verb, options: allowed, flags, args: most }: CommandDecl) {
  const args: string[] = []
  const options: Record<string, string | true> = {}
  for (let at = 0; at < argv.length; at++) {
    const word = argv[at] as string
    if (!word.startsWith('--')) {
      args.push(word)
      continue
    }
    const name = word.slice(2)
    if (!allowed.includes(name)) throw new WfError('WF-E-USAGE', `${verb} has no option ${word}`)
    if (Object.hasOwn(options, name)) throw new WfError('WF-E-USAGE', `${word} is given twice`)
    options[name] = flags.includes(name) || valueAfter(argv, ++at, word)
  }
  if (args.length > most) throw new WfError('WF-E-USAGE', `${verb} takes at most ${most} name(s): ${args.join(' ')}`)
  return { args, options }
}

export function invocationOf(command: CommandDecl, argv: readonly string[], context: Context): Invocation {
  const { provider, ...rest } = context
  const base = { ...parse(argv, command), context: rest }
  if (command.class === 'offline') return base
  // M0 has no `manage` or `paid` command. Their capabilities arrive with them in M1.
  if (command.class !== 'read') throw new WfError('WF-E-NOT-BUILT', `${command.class} commands are built in M1`)
  return {
    ...base,
    keyVariable: async () => (await provider()).keyVariable,
    provider: async () => {
      const module = await provider()
      const key = providerKey(userDirs(context.env).config, context.env, module.service, module.keyVariable)
      return key === undefined ? undefined : readOnly(module.createProvider(key))
    },
  }
}

/** Runs one command and returns its exit code. Every failure is printed with all of its fields. */
export async function run(argv: readonly string[], context: Context): Promise<number> {
  try {
    const [verb, ...rest] = argv
    const command = COMMANDS.find((each) => each.verb === verb)
    const load = command && VERBS[command.verb]
    if (!command || !load) {
      throw new WfError('WF-E-USAGE', `there is no command "${verb ?? ''}"`, {
        next: `Use one of: ${COMMANDS.map((each) => each.usage).join('; ')}`,
      })
    }
    await (await load()).default(invocationOf(command, rest, context))
    return 0
  } catch (error) {
    const known = error instanceof WfError ? error : new WfError('WF-E-INTERNAL', String(error))
    context.io.out(JSON.stringify(known.fields(), null, 2))
    return 1
  }
}
