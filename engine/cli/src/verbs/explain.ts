import { existsSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { resolve, type Sourced, WfError } from '@wf/core'
import type { Invocation } from '../context'
import { loadProject } from '../workspace'

const RANKS = { 1: 'default', 2: 'variant', 3: 'profile', 4: 'project', 5: 'shot' } as const

export default async function explain({ args, options, context }: Invocation): Promise<void> {
  const [name] = args
  if (!name) throw new WfError('WF-E-USAGE', 'explain needs a project')
  const { root, env, io } = context
  const { loaded } = await loadProject(root, env, name)
  const tree = resolve(loaded, typeof options.shot === 'string' ? options.shot : undefined)
  const where = (file: string) => (file.startsWith(root) ? relative(root, file) : file)
  const line = (label: string, { value, source }: Sourced) =>
    io.out(`  ${label} = ${JSON.stringify(value)}  [${source.rank} ${RANKS[source.rank]}: ${where(source.file)}]`)

  io.out(`${tree.project}: profile ${tree.profile}, ${tree.workflow}, ${tree.format.id}`)
  for (const file of [
    join(dirname(loaded.files.profile), 'RULES.md'),
    join(dirname(loaded.files.workflow), 'SKILL.md'),
  ]) {
    if (existsSync(file)) io.out(`  read ${where(file)}`)
  }
  for (const [role, sourced] of Object.entries(tree.bindings)) line(role, sourced)
  for (const [owner, values] of [...Object.entries(tree.settings), ...Object.entries(tree.parameters)]) {
    for (const [key, sourced] of Object.entries(values)) line(`${owner}.${key}`, sourced)
  }
  for (const each of tree.unused) io.out(`  unused: ${each}`)
}
