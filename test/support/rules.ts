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
/** Kinds of code no rule here reads, so none may appear. */
const UNREAD = /\.(js|cjs|mts|cts|jsx|tsx|py|sh)$/
const layerOf = (file: string) => file.split('/')[0] as string
const PACKAGES: Record<string, string> = { '@wf/core': 'engine', '@wf/cli': 'engine' }

/** Words for subjects, styles, tools, codecs, formats, GPUs, drivers, renderers and providers. */
const FOREIGN =
  /\b(hero|h264|h265|hevc|prores|aac|optix|blender|cycles|eevee|remotion|react|ffmpeg|elevenlabs|runpod|nvidia|rtx|cuda|pip|felt|kitchen|mp4|mov|mkv|png|jpe?g|wav|exr|youtube|tiktok|vp8|vp9|av1|webm|gif|tiff|libx264|a100|h100|camera|stage|caption)\b/i
/** The engine's own vocabulary: the plan's §7 contract names this field of a pod. */
const VOCABULARY = new Set(['cudaVersion', 'minCuda'])
/** A tool's name may appear only inside a capability named for it. */
const TOOLS = /\b(blender|remotion|ffmpeg|elevenlabs)\b/i
/** All that product code may take from the filesystem: reading, and tightening a mode. Writing has one home. */
const MAY_USE =
  /^(existsSync|readFileSync|readdirSync|statSync|lstatSync|realpathSync|chmodSync|readFile|readdir|stat)$/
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
  if (UNREAD.test(file)) bad('file-type', 'code of a kind no rule reads')
}

function importDirection({ file, layer, bad }: Source, from: string, typeOnly: boolean): void {
  const resolved = from.startsWith('.') ? posix.join(posix.dirname(file), from) : undefined
  const target = resolved ? layerOf(resolved) : PACKAGES[from]
  if (from.startsWith('@wonderframe/')) bad('carried', `${from} is from the old repository`)
  if (target && FORBIDDEN[layer]?.includes(target)) bad('dependencies', `${layer} imports ${from}`)
  if (/(@remotion\/|^remotion$|^react($|\/|-dom))/.test(from)) bad('no-local-render', `imports ${from}`)
  const own = capabilityOf(file)
  const other = resolved && capabilityOf(resolved)
  if (own && other && other !== own && !typeOnly) {
    bad(own.startsWith('compositor') ? 'compositor' : 'capability-import', `imports ${from}`)
  }
}

/** Ways to reach a module or a program that the import rules would not see. */
const BACK_DOORS = /^(node:)?(module|worker_threads|cluster|vm)$/

/** Only an adapter may ask which system this is, or open something with it. */
function system({ file, product, all, bad }: Source, from: string): void {
  if (!product || file.startsWith('engine/cli/src/platform/')) return
  if (/^(node:)?os$/.test(from)) bad('platform', 'asks the system which it is')
  const names = importedNames(all, from)
  const takes = (name: string) => names.includes(name) || names.includes('*')
  if (/^(node:)?process$/.test(from) && takes('platform')) bad('platform', 'asks the system which it is')
  if (/\/spawn$/.test(from) && takes('openWith')) bad('platform', 'opens things itself')
}

/** Programs are started, and files written, in one place each; in tests, only by the guard. */
function programs({ file, layer, product, bad }: Source, from: string, dynamic: boolean): void {
  if (product && BACK_DOORS.test(from)) bad('no-local-render', `imports ${from}`)
  if (!/^(node:)?(child_process|fs|fs\/promises)$/.test(from)) return
  if (product && dynamic) bad('no-local-render', `loads ${from} where no rule can see what it takes`)
  if (!from.endsWith('child_process')) return
  if (product && file !== 'engine/cli/src/spawn.ts') bad('no-local-render', 'starts programs outside spawn.ts')
  if (layer === 'test' && !GUARD.includes(file)) bad('guard', 'a test starts programs outside the guard')
}

function writers({ file, layer, product, all, bad }: Source, from: string, dynamic: boolean): void {
  const test = layer === 'test' && !GUARD.includes(file)
  // The product's writer is for the product: a test uses it only to see that it refuses.
  if (test && file !== 'test/no-local-render.test.ts' && /engine\/cli\/src\/write$/.test(from)) {
    bad('guard', 'a test writes with the product writer')
  }
  if (!/^(node:)?fs(\/promises)?$/.test(from)) return
  const names = importedNames(all, from)
  const written = names.filter((name) => WRITES.test(name) || name === '*')
  // A test reads with the same list as the product, so that no other spelling of a writer gets through.
  const other = names.filter((name) => !MAY_USE.test(name))
  if (test && (dynamic || other.length > 0)) bad('guard', `a test writes with ${other.join(', ') || from}`)
  if (!product || file === 'engine/cli/src/write.ts') return
  if (written.length + other.length > 0) bad('no-local-render', `takes ${other.join(', ')} from the filesystem`)
}

function isClock(all: Token[], at: number): boolean {
  const name = all[at]?.text ?? ''
  const next = `${all[at + 1]?.text}${all[at + 2]?.text}`
  if (['randomBytes', 'randomUUID', 'randomInt', 'getRandomValues'].includes(name)) return true
  if (name === 'Math') return next === '.random'
  if (name === 'performance') return next === '.now'
  if (name === 'process') return next === '.hrtime'
  if (name !== 'Date') return false
  // `Date()` gives the time of day as text, and `new Date()` as a value. With an argument, both are pure.
  const called = all[at - 1]?.text === 'new' ? next === '()' || next.startsWith(';') : all[at + 1]?.text === '('
  return next === '.now' || called
}

function isDestructuredCreate(all: Token[], at: number): boolean {
  if (all[at]?.text !== 'create') return false
  return ['{', ','].includes(all[at - 1]?.text ?? '') && [',', '}', ':'].includes(all[at + 1]?.text ?? '')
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
    'one-door',
    'reaches create by another spelling outside provision.ts',
    ({ all, file }, at) =>
      !file.endsWith('/provision.ts') &&
      ((all[at]?.kind === 'string' && all[at]?.text === 'create' && all[at - 1]?.text === '[') ||
        isDestructuredCreate(all, at)),
  ],
  [
    'no-local-render',
    'reaches a module by a back door',
    ({ all }, at) => ['getBuiltinModule', 'createRequire'].includes(all[at]?.text ?? ''),
  ],
  [
    'platform',
    'takes the process apart, and with it which system this is',
    ({ all, file }, at) =>
      all[at]?.text === 'process' &&
      all[at - 1]?.text === '=' &&
      all[at - 2]?.text === '}' &&
      !file.startsWith('engine/cli/src/platform/'),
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

function toolWords({ all, bad }: Source): void {
  for (const { text } of spoken(all)) {
    const tool = TOOLS.exec(words(text))?.[0]
    if (tool) bad('own-tool', `names the tool ${tool}`)
  }
}

function checkCode(source: Source, text: string, names: Names): void {
  for (const { from, typeOnly, dynamic } of imports(text)) {
    importDirection(source, from, typeOnly)
    system(source, from)
    programs(source, from, dynamic)
    writers(source, from, dynamic)
  }
  if (!source.product) return
  for (const at of source.all.keys()) {
    for (const [rule, what, broken] of TOKEN_RULES) if (broken(source, at)) source.bad(rule, what)
  }
  if (source.layer === 'engine') engineWords(source)
  if (source.layer === 'infra') toolWords(source)
  else providerWords(source)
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
