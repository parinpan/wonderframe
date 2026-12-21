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

export default async function doctor({ context, provider }: Invocation): Promise<void> {
  const { env, io, root } = context
  const problems: string[] = []
  const major = Number(process.versions.node.split('.')[0])
  io.out(`node ${process.versions.node}`)
  if (major < 24) problems.push('Node 24 or newer is needed')
  for (const [tool, args] of TOOLS) {
    const found = versionOf(tool, args)
    if (found === undefined) problems.push(`${tool} is not installed`)
    else io.out(`${tool}: found`)
  }

  const dirs = userDirs(env)
  for (const [name, dir] of Object.entries(dirs)) {
    const mode = existsSync(dir) ? (statSync(dir).mode & 0o777).toString(8) : 'missing'
    io.out(`${name}: ${dir} (${mode})`)
    if (name === 'config' && existsSync(dir) && statSync(dir).mode & 0o077) problems.push(`${dir} is open to others`)
  }
  if (readCredentials(dirs.config)) {
    if (existsSync(sshKeyFile(dirs.config))) refuseReadableByOthers(sshKeyFile(dirs.config))
    else problems.push('the SSH key is missing')
    io.out(`credentials: ${credentialsFile(dirs.config)} (values are never shown)`)
  } else io.out('not set up: the owner runs `npm run wf -- setup`')

  const settings = join(root, '.claude/settings.json')
  const rules = existsSync(settings) ? JSON.parse(readFileSync(settings, 'utf8')).permissions : undefined
  if (rules?.deny?.length > 0 && rules?.ask?.length > 0) io.out(`agent rules: ${rules.deny.length} deny, ${rules.ask.length} ask`)
  else problems.push('.claude/settings.json has no agent rules')
  for (const name of ['XDG_CONFIG_HOME', 'XDG_STATE_HOME']) {
    if (env[name]) io.out(`note: ${name} is set; add its path to the agent rules`)
  }

  const module = await context.provider()
  if (env[module.keyVariable]) io.out(`warning: ${module.keyVariable} is in the environment; it is read only on CI`)
  const reach = await provider?.()
  if (!reach) io.out('remote work: not set up (no provider key)')
  else {
    const { usd, prepaid } = await reach.balance()
    io.out(`remote work: balance $${usd.toFixed(2)}${prepaid ? '' : ', NOT prepaid: there is no hard stop'}`)
  }
  if (problems.length > 0) throw new WfError('WF-E-DATA', problems.join('; '), { missing: problems })
  io.out('ok')
}
