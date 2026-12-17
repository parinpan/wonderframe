import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { InventedWorkspace } from './invented-workspace'

/*
 * A workspace of any size, for finding out what costs more as there is more of it. The one film in it that is
 * measured is always the same. Files are small, because what is tested is how many there are.
 */

export interface Size {
  /** How many of them the measured film's own pack has. The others are spread over packs that it does not use. */
  readonly inItsPack: number
  readonly otherPacks: number
  readonly inEachOther: number
  readonly profiles: number
  readonly films: number
}
export const FEW: Size = { inItsPack: 10, otherPacks: 0, inEachOther: 0, profiles: 1, films: 1 }
export const MANY: Size = { inItsPack: 100, otherPacks: 49, inEachOther: 100, profiles: 300, films: 1000 }

export const MEASURED = 'measured'
const FILES_AT_ONCE = 200

const thing = (name: string) => ({
  summary: `An invented thing called ${name}`,
  licence: 'invented',
  parts: { whole: 'All of it' },
  surfaces: { structure: 'All of it' },
  forms: { blender: './thing.py' },
})
const manifest = { type: 'module', wonderframe: {} }

/** `shots` is how long the measured film is. Each has three things in it and something happening. */
export async function libraryOf(size: Size, shots: number): Promise<InventedWorkspace> {
  const workspace = await InventedWorkspace.of([])
  const { root } = workspace.where
  const files = new Map<string, object | string>()
  const packs = [size.inItsPack, ...Array<number>(size.otherPacks).fill(size.inEachOther)]
  for (const [pack, things] of packs.entries()) {
    files.set(`extensions/pack-lot-${pack}/package.json`, manifest)
    for (let index = 0; index < things; index += 1) {
      const folder = `extensions/pack-lot-${pack}/resources/thing-${index}`
      files.set(`${folder}/resource.json`, thing(`thing-${index}`))
      files.set(`${folder}/thing.py`, `"""Thing ${index}. It is declared and never built."""\n`)
    }
  }
  const { default: daylight } = await import('../parts/profiles/daylight/profile.json')
  for (let index = 0; index < size.profiles; index += 1) {
    files.set(`profiles/look-${index}/package.json`, manifest)
    files.set(`profiles/look-${index}/profile.json`, { ...daylight, id: `look-${index}` })
  }
  for (let index = 0; index < size.films; index += 1) {
    const id = index === 0 ? MEASURED : `film-${index}`
    files.set(`projects/${id}/project.json`, choicesOf(id))
    files.set(`projects/${id}/production.json`, productionOf(id, shots))
    files.set(`projects/${id}/words/en.json`, { line: 'Here it {now}is.' })
  }
  const waiting = [...files]
  for (let start = 0; start < waiting.length; start += FILES_AT_ONCE) {
    await Promise.all(
      waiting.slice(start, start + FILES_AT_ONCE).map(async ([name, content]) => {
        const path = join(root, name)
        await mkdir(join(path, '..'), { recursive: true })
        await writeFile(path, typeof content === 'string' ? content : JSON.stringify(content))
      }),
    )
  }
  return workspace
}

function choicesOf(id: string): object {
  const tools = { renderers: ['blender'], compositor: 'remotion', narrator: null, reviews: [], packs: ['lot-0'] }
  return {
    id,
    summary: 'Invented',
    keywords: [],
    profile: 'look-0',
    language: 'en',
    format: 'social/vertical',
    ...tools,
  }
}

export function productionOf(id: string, shots: number): object {
  const shot = (index: number) => ({
    id: `shot-${index}`,
    say: 'line',
    layers: [
      {
        kind: 'stage',
        set: { id: 'lot-0/thing-0' },
        cast: { one: { id: 'lot-0/thing-1' }, other: { id: 'lot-0/thing-2' } },
        camera: { on: 'one.whole', framing: 'near' },
        light: 'interior',
        lightFor: 'one.whole',
        guide: 'lamp',
        creep: 'slow',
      },
    ],
    beats: [{ cue: 'now', actions: [{ verb: 'attend', target: 'other.whole' }] }],
  })
  return { id, shots: Array.from({ length: shots }, (_, index) => shot(index)) }
}
