import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { BLENDER } from './proofs/support/furry-shot'
import { exists, packages, ROOT } from './repository'

/*
 * Whatever an owner draws with can be wrong in ways that only Blender shows: a map turned around, a joint that swells
 * the wrong way. So an owner keeps checks beside it, in `test/blender/`, and each runs where its subject does.
 */

const SUPPORT = join(ROOT, 'test/support/blender')
const ENGINE = join(ROOT, 'extensions/renderer-blender/blender')

const owners = (await packages()).filter(({ layer }) => layer === 'extensions' || layer === 'profiles')
const checked = []
for (const { layer, folder } of owners) {
  const place = join(ROOT, layer, folder, 'test/blender')
  if (await exists(place)) checked.push({ owner: `${layer}/${folder}`, files: await scriptsIn(place) })
}

async function scriptsIn(folder: string): Promise<string[]> {
  return (await readdir(folder)).filter((name) => name.endsWith('.py')).map((name) => join(folder, name))
}

/** Every resource, by the name that Python imports it by. */
async function resourcePackages(): Promise<Record<string, string>> {
  const found: Record<string, string> = {}
  for (const { layer, folder } of owners) {
    const place = join(ROOT, layer, folder, 'resources')
    const names = (await exists(place)) ? await readdir(place) : []
    const owner = folder.replace(/^pack-/, '').replaceAll('-', '_')
    for (const name of names) found[`assets.${owner}.${name.replaceAll('-', '_')}`] = join(place, name)
  }
  return found
}

/** What each check said: nothing, if it found nothing wrong. */
async function runChecks(files: readonly string[]): Promise<Record<string, string>> {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-checks-'))
  try {
    const [job, said] = [join(folder, 'job.json'), join(folder, 'said.json')]
    const pythonPath = [ENGINE, SUPPORT]
    await writeFile(job, JSON.stringify({ pythonPath, packages: await resourcePackages(), files, said }))
    const script = join(SUPPORT, 'check.py')
    const blender = spawn(BLENDER, ['--background', '--factory-startup', '--python', script, '--', job])
    const heard: string[] = []
    for (const stream of [blender.stdout, blender.stderr]) stream.on('data', (text) => heard.push(String(text)))
    await new Promise((resolve, reject) => blender.on('close', resolve).on('error', reject))
    if (!(await exists(said))) throw new Error(`Blender never finished:\n${heard.join('')}`)
    return JSON.parse(await readFile(said, 'utf8'))
  } finally {
    await rm(folder, { recursive: true })
  }
}

describe.each(checked)('$owner', ({ files }) => {
  test('is right where only Blender can tell', async () => {
    const said = await runChecks(files)
    expect(Object.keys(said).length).toBeGreaterThan(0)
    expect(Object.fromEntries(Object.entries(said).filter(([, wrong]) => wrong))).toEqual({})
  })
})
