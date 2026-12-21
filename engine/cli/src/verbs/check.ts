import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { compile, lookKey, sha256, WfError } from '@wf/core'
import type { Invocation } from '../context'
import { declsOf, unitsOf } from '../plan'
import { loadProject, projectNames, roots } from '../workspace'

const PROFILE_FILES = ['profile.json', 'RULES.md', 'README.md']

/** A profile holds choices, never structure or copies. */
export function checkProfiles(root: string, env: Parameters<typeof roots>[1]): void {
  for (const base of roots(root, env)) {
    const dir = join(base, 'profiles')
    for (const profile of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
      if (!profile.isDirectory()) continue
      const extra = readdirSync(join(dir, profile.name)).filter((file) => !PROFILE_FILES.includes(file))
      if (extra.length > 0) {
        throw new WfError('WF-E-DATA', `profiles/${profile.name} may not hold ${extra.join(', ')}`)
      }
    }
  }
}

export default async function check({ args, context }: Invocation): Promise<void> {
  const { root, env, io } = context
  checkProfiles(root, env)
  const names = args.length > 0 ? args : projectNames(root, env)
  if (names.length === 0) io.out('there are no projects yet')
  for (const name of names) {
    const workspace = await loadProject(root, env, name)
    const plan = compile(workspace.loaded)
    const units = unitsOf(workspace, plan)
    const whole = plan.shots[0]?.tree
    const looks = plan.shots.map(({ tree }) => lookKey({ tree, decls: declsOf(workspace), inputs: workspace.inputs }))
    const key = looks.length > 0 ? sha256(looks.join()) : 'no shots'
    io.out(
      `${name}: ${plan.shots.length} shots, ${plan.frames} frames, ${units.length} work units, look ${key.slice(0, 12)}`,
    )
    for (const each of whole?.unused ?? []) io.out(`  unused: ${each}`)
  }
}
