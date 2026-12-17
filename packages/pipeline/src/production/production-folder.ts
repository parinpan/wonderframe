import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  type FactSheet,
  FactSheetSchema,
  NarrationScript,
  type NarrationTrack,
  NarrationTrackSchema,
  type SceneSpeechData,
} from '@wonderframe/core'
import { type Cut, type Production, ProductionSchema, type Words, WordsSchema } from '@wonderframe/core/production'
import { EstimateProvider } from '../narration/estimate'
import { workspace } from '../workspace'

/** A video's folder: its shots, words, facts and, once recorded, its voice. */
export class ProductionFolder {
  readonly path: string
  private readonly language: string

  constructor(
    readonly id: string,
    { language = 'en', root = workspace.productions }: { language?: string; root?: string } = {},
  ) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" is not a production id`)
    this.path = join(root, id)
    this.language = language
  }

  async production(): Promise<Production> {
    const module: { default: unknown } = await import(pathToFileURL(join(this.path, 'production.ts')).href)
    const production = ProductionSchema.parse(module.default)
    if (production.id !== this.id) throw new Error(`productions/${this.id} declares itself "${production.id}"`)
    return production
  }

  async words(): Promise<Words> {
    return WordsSchema.parse(await this.readJson(join('words', `${this.language}.json`)))
  }

  async facts(): Promise<FactSheet> {
    return FactSheetSchema.parse(await this.readJson('facts.json'))
  }

  /** The recorded voice where there is one; otherwise honest silence with estimated timing. */
  async speech(production: Production, words: Words): Promise<Record<string, SceneSpeechData>> {
    const recorded = (await this.narration())?.scenes ?? {}
    const speech: Record<string, SceneSpeechData> = {}
    for (const { say } of production.shots) {
      const text = new NarrationScript(words[say] ?? '').spokenText
      if (text === '') continue
      const take = recorded[say]
      speech[say] = take?.text === text ? take : await estimate(text)
    }
    return speech
  }

  /** Shots left silent in a production that has a recorded voice, usually because their words changed. */
  async unvoicedShots({ shots }: Cut): Promise<string[]> {
    const takes = Object.values((await this.narration())?.scenes ?? {})
    if (!takes.some(({ audioFile }) => audioFile !== null)) return []
    return shots
      .filter(({ speech }) => speech.audioFile === null)
      .map(({ scene }) => `${scene.id}: its words do not match any recorded take`)
  }

  private async narration(): Promise<NarrationTrack | undefined> {
    try {
      return NarrationTrackSchema.parse(await this.readJson('narration.json'))
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined
      throw error
    }
  }

  private async readJson(name: string): Promise<unknown> {
    return JSON.parse(await readFile(join(this.path, name), 'utf8'))
  }
}

async function estimate(text: string): Promise<SceneSpeechData> {
  const take = await new EstimateProvider().speak({ text, previousText: '', nextText: '' })
  return {
    text,
    requestHash: 'estimate',
    audioFile: null,
    durationSeconds: take.characterEndSeconds.at(-1) ?? 0,
    characterStartSeconds: [...take.characterStartSeconds],
    characterEndSeconds: [...take.characterEndSeconds],
  }
}
