import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { ActionSet, Curve, Verb } from '@wonderframe/core'

/* The engine's own verbs and curves, read from the manifest as `wf` would. */

const PACKAGE = resolve(import.meta.dirname, '../..')

async function load<Part>(files: Readonly<Record<string, string>>): Promise<Map<string, Part>> {
  const loaded = Object.entries(files).map(async ([name, file]) => {
    const module: { default: Part } = await import(join(PACKAGE, file))
    return [name, module.default] as const
  })
  return new Map(await Promise.all(loaded))
}

const { wonderframe } = JSON.parse(await readFile(join(PACKAGE, 'package.json'), 'utf8'))

export const standard: ActionSet = {
  verbs: await load<Verb>(wonderframe.verbs),
  curves: await load<Curve>(wonderframe.curves),
  phrases: new Map(),
}
