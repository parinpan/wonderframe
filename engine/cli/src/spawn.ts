import { execFileSync } from 'node:child_process'
import { WfError } from '@wf/core'

/** The only module that starts programs, and only these. No renderer, encoder or converter is among them. */
const ALLOWED = ['git', 'ssh', 'ssh-keygen', 'tar', 'open', 'xdg-open'] as const
export type Tool = (typeof ALLOWED)[number]

export function runTool(tool: Tool, args: readonly string[]): string {
  if (!(ALLOWED as readonly string[]).includes(tool)) throw new WfError('WF-E-SPAWN', `${tool} is not allowed here`)
  return execFileSync(tool, [...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/** What a tool says about itself, or undefined when it cannot be run. */
export function versionOf(tool: Tool, args: readonly string[]): string | undefined {
  try {
    return runTool(tool, args).split('\n')[0] ?? ''
  } catch (error) {
    return (error as { code?: string }).code === 'ENOENT' ? undefined : 'present'
  }
}
