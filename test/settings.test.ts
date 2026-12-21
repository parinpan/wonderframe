/** The agent rules (plan §10.1). M0 criterion 5 also needs them run in a live session, which no test can do. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMANDS } from '../engine/cli/src/commands'
import { REPO } from './support/sandbox'

const settings = JSON.parse(readFileSync(join(REPO, '.claude/settings.json'), 'utf8'))
const { deny, ask } = settings.permissions as { deny: string[]; ask: string[] }

describe('the agent rules', () => {
  it('keep the spend channels and the owner-only commands closed', () => {
    for (const rule of [
      'mcp__plugin_runpod_runpod__*',
      'Skill(runpod:*)',
      'mcp__terminal__*',
      'mcp__claude-in-chrome__*',
      'mcp__computer-use__*',
      'Bash(*api.runpod.io*)',
      'Bash(*rest.runpod.io*)',
      'Bash(*git*push*)',
      'Bash(*approvals.json*)',
      'Read(//**/.env*)',
      'Read(//**/wf-export*)',
      'Read(//**/wonderframe/credentials.json)',
    ]) {
      expect(deny).toContain(rule)
    }
    expect(Object.values(settings.enabledPlugins)).toEqual([false])
    expect(ask).toContain('mcp__*')
  })

  it('deny every command marked denied, ask for every paid one, in any spelling', () => {
    for (const { verb, claude } of COMMANDS) {
      if (claude === 'denied') expect(deny).toContain(`Bash(*wf*${verb}*)`)
    }
    const paid = ['render', 'still', 'image', 'x1', 'resolve', 'narrate']
    for (const verb of [...paid, ...COMMANDS.filter((c) => c.class === 'paid').map((c) => c.verb)]) {
      expect(ask).toContain(`Bash(*wf*${verb}*)`)
      expect(ask).toContain(`Bash(*engine/cli*${verb}*)`)
    }
  })
})
