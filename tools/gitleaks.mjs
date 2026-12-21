// The pinned secret scanner. `install` downloads it and checks its hash; `scan` checks what is staged, `scan-all` the
// history. It fails closed: without the scanner nothing passes.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const VERSION = '8.30.1'
/** @type {Record<string, [string, string]>} */
const BUILDS = {
  'darwin-arm64': ['darwin_arm64', 'b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5'],
  'linux-x64': ['linux_x64', '551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb'],
}
const tools = resolve(import.meta.dirname, '../.tools')
const dir = join(tools, `gitleaks-${VERSION}`)
const binary = join(dir, 'gitleaks')

async function install() {
  const build = BUILDS[`${process.platform}-${process.arch}`]
  if (!build) throw new Error(`no pinned scanner for ${process.platform}-${process.arch}`)
  const [name, sha256] = build
  const url = `https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/gitleaks_${VERSION}_${name}.tar.gz`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const found = createHash('sha256').update(data).digest('hex')
  if (found !== sha256) throw new Error(`the download's sha256 is ${found}, not the pinned ${sha256}`)
  mkdirSync(dir, { recursive: true })
  const archive = join(mkdtempSync(join(tools, 'download-')), 'gitleaks.tar.gz')
  writeFileSync(archive, data)
  execFileSync('tar', ['-xzf', archive, '-C', dir, 'gitleaks'])
}

const [command, repo = '.'] = process.argv.slice(2)
if (command === 'install') await install()
else if (command === 'scan' || command === 'scan-all') {
  if (!existsSync(binary)) {
    console.error('the secret scanner is not installed: run `node tools/gitleaks.mjs install`')
    process.exit(2)
  }
  const staged = command === 'scan' ? ['--pre-commit', '--staged'] : []
  try {
    execFileSync(binary, ['git', ...staged, '--redact', '--no-banner', resolve(repo)], { stdio: 'inherit' })
  } catch {
    process.exit(1)
  }
} else {
  console.error('use: gitleaks.mjs install | scan [repo] | scan-all [repo]')
  process.exit(2)
}
