import { createHash } from 'node:crypto'
import { z } from 'zod'
import { WfError } from './errors'

/** Reads JSON text that a person wrote, refusing anything that says one key twice in one place. */
export function parseData(file: string, text: string): unknown {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (error) {
    throw new WfError('WF-E-DATA', `${file} is not JSON: ${error instanceof Error ? error.message : error}`)
  }
  const twice = repeatedKeys(text)
  if (twice.length > 0) {
    throw new WfError('WF-E-DATA', `${file} says ${twice.join(', ')} twice in one place, so one would be lost`)
  }
  return data
}

/** JSON keeps the last of two equal keys and says nothing. Expects text that is known to be JSON. */
function repeatedKeys(text: string): string[] {
  const repeated: string[] = []
  const open: Set<string>[] = []
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|[{}]/g)) {
    if (token === '{') open.push(new Set())
    if (token === '}') open.pop()
    if (key === undefined) continue
    const name: string = JSON.parse(key)
    if (open.at(-1)?.has(name)) repeated.push(`"${name}"`)
    open.at(-1)?.add(name)
  }
  return repeated
}

export function checked<Schema extends z.ZodType>(file: string, data: unknown, schema: Schema): z.output<Schema> {
  const result = schema.safeParse(data)
  if (result.success) return result.data
  throw new WfError('WF-E-DATA', `${file}:\n${z.prettifyError(result.error)}`)
}

/** One text for one value: keys sorted, no spaces. Hashes and tags are taken over this. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const text = JSON.stringify(value)
    if (text === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
      throw new WfError('WF-E-DATA', `${String(value)} has no canonical JSON form`)
    }
    return text
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const entries = Object.entries(value)
    .filter(([, item]) => item !== undefined)
    // Keys are unique, so two are never equal.
    .sort(([a], [b]) => (a < b ? -1 : 1))
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`
}

export function sha256(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}
