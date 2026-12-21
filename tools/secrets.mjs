// The built-in secret scan (plan §4, 6-DESTR-15): a private-key header or the mark of an export bundle, in what is
// staged (`scan`) or in any commit (`scan-all`). It needs only Git, and backs up the pinned scanner.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

/** @type {[string, RegExp][]} */
const FINDINGS = [
  ['a private key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/],
  // Put together here so that this file does not carry the mark it looks for.
  ['an export bundle', new RegExp(['wonderframe', 'export', 'bundle'].join('-'))],
]
const PLAIN = ['--text', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/']
/** @type {Record<string, string[]>} */
const READS = {
  scan: ['diff', '--cached', ...PLAIN],
  'scan-all': ['log', '--all', '-m', '--patch', '--format=commit %H', ...PLAIN],
}

const [command, repo = '.'] = process.argv.slice(2)
const reading = READS[command ?? '']
if (!reading) {
  console.error('use: secrets.mjs scan [repo] | scan-all [repo]')
  process.exit(2)
}
const text = execFileSync('git', ['-C', resolve(repo), ...reading], { encoding: 'utf8', maxBuffer: 1 << 29 })
let file = ''
// Inside a hunk every `+` line is content, even one that reads like a file header.
let hunk = false
const found = new Set()
for (const line of text.split('\n')) {
  if (line.startsWith('diff --git ')) hunk = false
  else if (line.startsWith('@@')) hunk = true
  else if (!hunk && line.startsWith('+++ ')) file = line.slice(6)
  else if (hunk && line.startsWith('+')) {
    for (const [what, pattern] of FINDINGS) if (pattern.test(line)) found.add(`${file}: looks like ${what}`)
  }
}
for (const each of found) console.error(each)
process.exit(found.size > 0 ? 1 : 0)
