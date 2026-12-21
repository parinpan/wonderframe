import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { WfError } from '@wf/core'
import type { Invocation } from '../context'
import { credentialsFile, readCredentials, refuseReadableByOthers, sshKeyFile } from '../credentials'
import { userDirs } from '../paths'
import { type Tool, versionOf } from '../spawn'

const TOOLS: readonly (readonly [Tool, readonly string[]])[] = [
  ['git', ['--version']],
  ['ssh', ['-V']],
  ['ssh-keygen', ['-?']],
  ['tar', ['--version']],
]

type Say = (line: string) => void

function tools(say: Say): string[] {
  const problems: string[] = []
  say(`node ${process.versions.node}`)
  if (Number(process.versions.node.split('.')[0]) < 24) problems.push('Node 24 or newer is needed')
  for (const [tool, args] of TOOLS) {
    if (versionOf(tool, args) === undefined) problems.push(`${tool} is not installed`)
    else say(`${tool}: found`)
  }
  return problems
}

const openToOthers = (dir: string) => existsSync(dir) && (statSync(dir).mode & 0o077) !== 0

function folders(env: Invocation['context']['env'], say: Say): string[] {
  const dirs = userDirs(env)
  for (const [name, dir] of Object.entries(dirs)) {
    const mode = existsSync(dir) ? (statSync(dir).mode & 0o777).toString(8) : 'missing'
    say(`${name}: ${dir} (${mode})`)
  }
  for (const name of ['XDG_CONFIG_HOME', 'XDG_STATE_HOME']) {
    if (env[name]) say(`note: ${name} is set; add its path to the agent rules`)
  }
  return openToOthers(dirs.config) ? [`${dirs.config} is open to others`] : []
}

function secrets(env: Invocation['context']['env'], say: Say): string[] {
  const { config } = userDirs(env)
  if (!readCredentials(config)) {
    say('not set up: the owner runs `npm run wf -- setup`')
    return []
  }
  say(`credentials: ${credentialsFile(config)} (values are never shown)`)
  if (!existsSync(sshKeyFile(config))) return ['the SSH key is missing']
  refuseReadableByOthers(sshKeyFile(config))
  return []
}

function agentRules(root: string, say: Say): string[] {
  const file = join(root, '.claude/settings.json')
  const rules = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).permissions : undefined
  if (!(rules?.deny?.length > 0 && rules?.ask?.length > 0)) return ['.claude/settings.json has no agent rules']
  say(`agent rules: ${rules.deny.length} deny, ${rules.ask.length} ask`)
  return []
}

async function remote({ context, provider, keyVariable }: Invocation): Promise<void> {
  const { env, io } = context
  const variable = await keyVariable?.()
  if (variable && env[variable]) io.out(`warning: ${variable} is in the environment; it is read only on CI`)
  const reach = await provider?.()
  if (!reach) return io.out('remote work: not set up (no provider key)')
  const { usd, prepaid } = await reach.balance()
  io.out(`remote work: balance $${usd.toFixed(2)}${prepaid ? '' : ', NOT prepaid: there is no hard stop'}`)
}

export default async function doctor(invocation: Invocation): Promise<void> {
  const { env, io, root } = invocation.context
  const problems = [...tools(io.out), ...folders(env, io.out), ...secrets(env, io.out), ...agentRules(root, io.out)]
  await remote(invocation)
  if (problems.length > 0) throw new WfError('WF-E-DATA', problems.join('; '), { missing: problems })
  io.out('ok')
}
