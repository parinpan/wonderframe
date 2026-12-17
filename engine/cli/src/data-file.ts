import { readFile } from 'node:fs/promises'
import { z } from 'zod'

/** Reads a JSON file that a person wrote. Every complaint names the file and the place in it. */
export async function readData<Schema extends z.ZodType>(file: string, schema: Schema): Promise<z.output<Schema>> {
  const result = schema.safeParse(parse(file, await textOf(file)))
  if (result.success) return result.data
  throw new Error(`${file}:\n${z.prettifyError(result.error)}`)
}

async function textOf(file: string): Promise<string> {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') throw new Error(`there is no ${file}`)
    throw error
  }
}

function parse(file: string, text: string): unknown {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (error) {
    throw new Error(`${file} is not JSON: ${error instanceof Error ? error.message : error}`)
  }
  const twice = repeatedKeys(text)
  if (twice.length > 0) throw new Error(`${file} says ${twice.join(', ')} twice in one place, so one would be lost`)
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
