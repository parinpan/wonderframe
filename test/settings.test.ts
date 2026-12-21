/** The agent rules (plan §10.1). M0 criterion 5 also needs them run in a live session, which no test can do. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMANDS } from '../engine/cli/src/commands'
import { REPO } from './support/sandbox'

const settings = JSON.parse(readFileSync(join(REPO, '.claude/settings.json'), 'utf8'))
const { deny, ask } = settings.permissions as { deny: string[]; ask: string[] }

/** Every rule of plan §10.1, so that removing any one is seen. */
const DENY = [
  'mcp__plugin_runpod_runpod__*',
  'Skill(runpod:*)',
  'mcp__terminal__*',
  'mcp__claude-in-chrome__*',
  'mcp__computer-use__*',
  'Bash(*api.runpod.io*)',
  'Bash(*rest.runpod.io*)',
  'Bash(runpodctl:*)',
  'Bash(flash:*)',
  'Bash(curl*runpod*)',
  'Bash(wget*runpod*)',
  'Bash(node *infra/runpod*)',
  'Bash(npx tsx infra/runpod*)',
  'Edit(//**/approvals.json)',
  'Write(//**/approvals.json)',
  'Bash(*approvals.json*)',
  'Edit(//**/.claude/settings*.json)',
  'Write(//**/.claude/settings*.json)',
  'Bash(*.claude/settings*)',
  'Edit(~/Library/Application Support/wonderframe/**)',
  'Write(~/Library/Application Support/wonderframe/**)',
  'Edit(~/.config/wonderframe/**)',
  'Write(~/.config/wonderframe/**)',
  'Edit(~/.local/state/wonderframe/**)',
  'Write(~/.local/state/wonderframe/**)',
  'Edit(//**/wf-validation-*/**)',
  'Write(//**/wf-validation-*/**)',
  'Bash(gh:*)',
  'Bash(*git*push*)',
  'Bash(git reset --hard:*)',
  'Bash(git clean:*)',
  'Bash(git checkout -- *)',
  'Bash(git filter-branch:*)',
  'Bash(git filter-repo:*)',
  'Bash(git update-ref -d:*)',
  'Bash(git branch -D:*)',
  'Bash(git tag -d:*)',
  'Bash(git commit --no-verify:*)',
  'Bash(rm -r:*)',
  'Bash(rm -R:*)',
  'Bash(rm -rf:*)',
  'Bash(rm -Rf:*)',
  'Bash(rm -fr:*)',
  'Bash(rm -fR:*)',
  'Bash(rm --recursive*)',
  'Bash(find * -delete*)',
  'Bash(script:*)',
  'Bash(expect:*)',
  'Bash(unbuffer:*)',
  'Bash(*wf*setup*)',
  'Bash(*wf*credentials*)',
  'Bash(*wf*approve*)',
  'Bash(*wf*reopen*)',
  'Bash(node *maintenance/*)',
  'Read(//**/.env*)',
  'Edit(//**/.env*)',
  'Read(~/Library/Application Support/wonderframe/**)',
  'Read(~/.config/wonderframe/**)',
  'Read(//**/wonderframe/credentials.json)',
  'Read(//**/wf-validation-*/config/**)',
  'Read(//**/wf-export*)',
]
const ASK = [
  'mcp__*',
  'Bash(*wf*render*)',
  'Bash(*wf*still*)',
  'Bash(*wf*image*)',
  'Bash(*wf*x1*)',
  'Bash(*wf*resolve*)',
  'Bash(*wf*narrate*)',
  'Bash(*engine/cli*render*)',
  'Bash(*engine/cli*still*)',
  'Bash(*engine/cli*image*)',
  'Bash(*engine/cli*x1*)',
  'Bash(*engine/cli*resolve*)',
  'Bash(*engine/cli*narrate*)',
  'Bash(ssh:*)',
  'Bash(scp:*)',
  'Bash(sftp:*)',
  'Bash(bash -c:*)',
  'Bash(sh -c:*)',
  'Bash(zsh -c:*)',
  'Bash(env:*)',
  'Bash(python*pty*)',
]

describe('the agent rules', () => {
  it('are all there', () => {
    expect([...deny].sort()).toEqual([...DENY].sort())
    expect([...ask].sort()).toEqual([...ASK].sort())
  })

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
