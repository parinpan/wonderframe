import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { livingProjects, type Package, packages, ROOT, textFiles } from './repository'

/*
 * One line a step, so that slow changes in size and reuse are seen. `npm run health` prints it for docs/health.md.
 * Numbers start a question; they do not answer it. See the wf-develop skill.
 */

const CODE = /\.(ts|tsx|py)$/
const NOT_WRITTEN_BY_HAND = /\.generated\.ts$/
/** Tests, and the skills that Remotion wrote. */
const NOT_FRAMEWORK = /\/(test|\.claude)\//

async function lines(places: readonly string[]): Promise<number> {
  const files = (await textFiles(places, CODE)).filter(
    ({ path }) => !NOT_WRITTEN_BY_HAND.test(path) && !NOT_FRAMEWORK.test(path),
  )
  return files.reduce((sum, { text }) => sum + text.trimEnd().split('\n').length, 0)
}

/** Shared parts that exactly one other package uses. Each needs a reason to be shared. */
function usedOnce(all: readonly Package[], living: readonly string[]): string[] {
  const users = all.filter(({ layer, folder }) => layer !== 'projects' || living.includes(folder))
  return all
    .filter(({ layer }) => layer === 'extensions')
    .filter(({ name }) => users.filter(({ dependencies }) => dependencies.includes(name)).length === 1)
    .map(({ folder }) => folder)
}

function secondsOfChecking(): number {
  const began = performance.now()
  execFileSync('npm', ['run', '--silent', 'check'], { cwd: ROOT, stdio: 'ignore' })
  return (performance.now() - began) / 1000
}

const all = await packages()
const living = await livingProjects(all)
const perFilm = await Promise.all(living.map((id) => lines([join('projects', id)])))
const contracts = (await textFiles(['engine/core/src/extensions.ts'], CODE)).flatMap(
  ({ text }) => text.match(/^export interface/gm) ?? [],
).length

const row = {
  date: new Date().toISOString().slice(0, 'yyyy-mm-dd'.length),
  'engine lines': await lines(['engine']),
  'extension lines': await lines(['extensions']),
  'profile lines': await lines(['profiles']),
  contracts,
  'most code in one film': Math.max(0, ...perFilm),
  'check, s': secondsOfChecking().toFixed(1),
  'extensions used once': usedOnce(all, living).length,
}
console.log(`| ${Object.keys(row).join(' | ')} |\n| ${Object.values(row).join(' | ')} |`)
console.log(`\nUsed once: ${usedOnce(all, living).join(', ') || 'none'}`)
