import { execFileSync } from 'node:child_process'
import { WfError } from '@wf/core'

/** The only module that starts programs, and only these. No renderer, encoder or converter is among them. */
const ALLOWED = ['git', 'ssh', 'ssh-keygen', 'tar'] as const
export type Tool = (typeof ALLOWED)[number]

export function runTool(tool: Tool, args: readonly string[]): string {
  if (!(ALLOWED as readonly string[]).includes(tool)) throw new WfError('WF-E-SPAWN', `${tool} is not allowed here`)
  return execFileSync(tool, [...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/** Shows a file with the system's own program. Only the platform adapters may import this. */
export function openWith(program: 'open' | 'xdg-open', path: string): void {
  execFileSync(program, [path], { stdio: 'ignore' })
}

/** What a tool says about itself, or undefined when it cannot be run. */
export function versionOf(tool: Tool, args: readonly string[]): string | undefined {
  try {
    return runTool(tool, args).split('\n')[0] ?? ''
  } catch (error) {
    return (error as { code?: string }).code === 'ENOENT' ? undefined : 'present'
  }
}
