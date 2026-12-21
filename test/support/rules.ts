/** The boundaries of plan §6 and §16, as checks over a set of files, so that a planted file needs no disk. */
import { posix } from 'node:path'
import { imports, type Token, tokens } from './lex'

export type Files = ReadonlyMap<string, string>
export interface Violation {
  rule: string
  file: string
  what: string
}

const code = (file: string) => /\.(ts|mjs)$/.test(file)
const layerOf = (file: string) => file.split('/')[0] as string
const PACKAGES: Record<string, string> = { '@wf/core': 'engine', '@wf/cli': 'engine' }

/** Words for subjects, styles, tools, codecs, formats, GPUs, drivers, renderers and providers. */
const FOREIGN =
  /\b(hero|h264|h265|hevc|prores|aac|optix|blender|cycles|eevee|remotion|react|ffmpeg|elevenlabs|runpod|nvidia|rtx|cuda|pip|felt|kitchen|mp4|mov|mkv|png|jpe?g|wav|exr|youtube|tiktok)\b/i
/** The engine's own vocabulary: the plan's §7 contract names this field of a pod. */
const VOCABULARY = new Set(['cudaVersion', 'minCuda'])
/** A tool's name may appear only inside a capability named for it. */
const TOOLS = /\b(blender|remotion|ffmpeg|elevenlabs)\b/i
const PROVIDER = /runpod|rest\.runpod|api\.runpod|\$\d+\.\d{2}\b/i
const POD_STATUS = /^(PROVISIONING|STARTING|EXITED|TERMINATED)$/
const WRITES =
  /^(writeFile|writeFileSync|appendFile|appendFileSync|write|writeSync|createWriteStream|copyFile|copyFileSync|cp|cpSync|link|linkSync|truncate|truncateSync|writev|writevSync|rename|renameSync|mkdtemp|mkdtempSync|mkdir|mkdirSync|rm|rmSync|unlink|unlinkSync|symlink|symlinkSync|open|openSync)$/

/** `split` breaks camelCase, so `runpodClient` and `heroAsset` are seen too. */
const words = (text: string) => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ')
const spoken = (all: Token[]) => all.filter((t) => t.kind === 'word' || t.kind === 'string')

function importedNames(all: Token[], module: string): string[] {
  return all.flatMap((token, at) => {
    if (token.kind !== 'string' || token.text !== module || all[at - 1]?.text !== 'from') return []
    let open = at
    while (open > 0 && !['import', 'export'].includes(all[open]?.text ?? '')) open--
    return all
      .slice(open + 1, at - 1)
      .filter((t) => t.kind === 'word' || t.text === '*')
      .map((t) => t.text)
  })
}

type Bad = (rule: string, what: string) => void
interface Source {
  file: string
  layer: string
  product: boolean
  all: Token[]
  bad: Bad
}
type Names = { assets: string[]; consumers: string[] }

const capabilityOf = (file: string) => /^library\/capabilities\/([^/]+)/.exec(file)?.[1]
const GUARD = ['test/support/workdir.ts', 'test/workdir.test.ts']
const FORBIDDEN: Record<string, readonly string[]> = {
  engine: ['library', 'profiles', 'projects', 'infra', 'test'],
  library: ['profiles', 'projects', 'infra', 'test'],
  infra: ['library', 'profiles', 'projects', 'test'],
}

function placement({ file, layer, bad }: Source): void {
  if (layer === 'profiles' && !/^profiles\/(README\.md|[^/]+\/(profile\.json|RULES\.md|README\.md))$/.test(file)) {
    bad('profile-files', 'a profile holds only profile.json, RULES.md and README.md')
  }
  if (layer === 'projects' && code(file)) bad('dependencies', 'a project holds no code')
}

function importDirection({ file, layer, bad }: Source, from: string, typeOnly: boolean): void {
  const resolved = from.startsWith('.') ? posix.join(posix.dirname(file), from) : undefined
  const target = resolved ? layerOf(resolved) : PACKAGES[from]
  if (from.startsWith('@wonderframe/')) bad('carried', `${from} is from the old repository`)
  if (target && FORBIDDEN[layer]?.includes(target)) bad('dependencies', `${layer} imports ${from}`)
  if (/(@remotion\/|^remotion$|^react($|\/|-dom))/.test(from)) bad('no-local-render', `imports ${from}`)
  const own = capabilityOf(file)
  const other = resolved && capabilityOf(resolved)
  if (own?.startsWith('compositor') && other && other !== own && !typeOnly) bad('compositor', `imports ${from}`)
}

/** Programs are started, and files written, in one place each; in tests, only by the guard. */
function programs({ file, layer, product, bad }: Source, from: string): void {
  if (from !== 'node:child_process' && from !== 'child_process') return
  if (product && file !== 'engine/cli/src/spawn.ts') bad('no-local-render', 'starts programs outside spawn.ts')
  if (layer === 'test' && !GUARD.includes(file)) bad('guard', 'a test starts programs outside the guard')
}

function writers({ file, layer, product, all, bad }: Source, from: string): void {
  if (!/^(node:)?fs(\/promises)?$/.test(from)) return
  const written = importedNames(all, from).filter((name) => WRITES.test(name) || name === '*')
  if (written.length === 0) return
  if (product && file !== 'engine/cli/src/write.ts') bad('no-local-render', `writes files with ${written.join(', ')}`)
  if (layer === 'test' && !GUARD.includes(file)) bad('guard', `a test writes with ${written.join(', ')}`)
}

function isClock(all: Token[], at: number): boolean {
  const name = all[at]?.text
  const next = `${all[at + 1]?.text}${all[at + 2]?.text}`
  if (name === 'Math') return next === '.random'
  if (name === 'performance') return next === '.now'
  if (name !== 'Date') return false
  return next === '.now' || (all[at - 1]?.text === 'new' && (next === '()' || next.startsWith(';')))
}

type TokenRule = readonly [string, string, (source: Source, at: number) => boolean]
const TOKEN_RULES: readonly TokenRule[] = [
  [
    'platform',
    'process.platform outside the platform adapters',
    ({ all, file }, at) =>
      all[at]?.text === 'process' && all[at + 2]?.text === 'platform' && !file.startsWith('engine/cli/src/platform/'),
  ],
  [
    'one-door',
    '.create( outside provision.ts',
    ({ all, file }, at) =>
      all[at]?.text === 'create' &&
      all[at - 1]?.text === '.' &&
      all[at + 1]?.text === '(' &&
      !file.endsWith('/provision.ts'),
  ],
  [
    'no-local-render',
    'names a renderer or encoder program',
    ({ all }, at) => all[at]?.kind === 'string' && /(^|\/)(ffmpeg|blender|magick)$/.test(all[at]?.text ?? ''),
  ],
  ['no-local-render', 'renders here', ({ all }, at) => ['renderStill', 'renderMedia'].includes(all[at]?.text ?? '')],
  [
    'no-local-render',
    'uses another runtime',
    ({ all }, at) => all[at]?.text === 'Bun' && ['spawn', 'write'].includes(all[at + 2]?.text ?? ''),
  ],
  [
    'pure-frames',
    'a clock or unseeded randomness',
    ({ all, file, layer }, at) => (file.startsWith('engine/core/') || layer === 'library') && isClock(all, at),
  ],
]

function engineWords({ all, bad }: Source): void {
  for (const { text, kind } of spoken(all)) {
    const term = FOREIGN.exec(words(text))?.[0]
    if (term && !VOCABULARY.has(text)) bad('engine-vocabulary', `names "${term}"`)
    if (kind === 'string' && /^(asset|role|capability|workflow|format):[a-z]/.test(text)) {
      bad('engine-vocabulary', `names the id ${text}`)
    }
    if (/maintenance|\btrash\b/i.test(words(text))) bad('maintenance', `refers to ${text}`)
  }
}

function providerWords({ all, bad }: Source): void {
  for (const { text, kind } of spoken(all)) {
    if (PROVIDER.test(words(text)) || (kind === 'string' && POD_STATUS.test(text))) bad('provider', `names ${text}`)
  }
  const priced = all.some(
    (token, at) => /usdPerHour/i.test(token.text) && all[at + 1]?.text === ':' && all[at + 2]?.kind === 'number',
  )
  if (priced) bad('provider', 'a price literal')
}

function namesConsumer(text: string, names: Names): boolean {
  return /(^|\/)(projects|profiles|fixtures)\//.test(text) || names.consumers.includes(text)
}

function libraryWords({ file, all, bad }: Source, names: Names): void {
  const capability = capabilityOf(file)
  const isAsset = (text: string) => text.startsWith('asset:') || names.assets.includes(text)
  for (const { text, kind } of spoken(all)) {
    const tool = TOOLS.exec(words(text))?.[0]
    if (tool && !capability?.includes(tool.toLowerCase())) bad('own-tool', `names the tool ${tool}`)
    if (kind !== 'string') continue
    if (capability && isAsset(text)) bad('capability-assets', `names ${text}`)
    if (namesConsumer(text, names)) bad('library-consumers', `names ${text}`)
  }
}

function checkCode(source: Source, text: string, names: Names): void {
  for (const { from, typeOnly } of imports(text)) {
    importDirection(source, from, typeOnly)
    programs(source, from)
    writers(source, from)
  }
  if (!source.product) return
  for (const at of source.all.keys()) {
    for (const [rule, what, broken] of TOKEN_RULES) if (broken(source, at)) source.bad(rule, what)
  }
  if (source.layer === 'engine') engineWords(source)
  if (source.layer !== 'infra') providerWords(source)
  if (source.layer === 'library') libraryWords(source, names)
}

export function check(files: Files, names: Names): Violation[] {
  const found: Violation[] = []
  for (const [file, text] of files) {
    const layer = layerOf(file)
    const source: Source = {
      file,
      layer,
      product: ['engine', 'library', 'infra'].includes(layer),
      all: code(file) ? tokens(text) : [],
      bad: (rule, what) => found.push({ rule, file, what }),
    }
    placement(source)
    if (code(file)) checkCode(source, text, names)
  }
  return found
}
