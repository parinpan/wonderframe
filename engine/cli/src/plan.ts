import type { CompiledPlan, Decl, WorkUnit } from '@wf/core'
import type { Workspace } from './workspace'

export function declsOf({ loaded }: Workspace): (owner: string) => Record<string, Decl> {
  return (owner) => loaded.capabilities.get(owner)?.settings ?? loaded.assets.get(owner)?.parameters ?? {}
}

/** The work of every capability the project binds. */
export function unitsOf({ loaded, capabilities }: Workspace, plan: CompiledPlan): WorkUnit[] {
  const bound = Object.entries(plan.shots[0]?.tree.bindings ?? {})
    .filter(([role]) => loaded.workflow.roles[role]?.kind === 'capability')
    .map(([, { value }]) => value)
  return [...new Set(bound)].sort().flatMap((id) => capabilities.get(id)?.units(plan) ?? [])
}
