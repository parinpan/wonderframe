import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { FactSheetSchema, NarrationTrackSchema, type FactSheet, type SceneSpeechData } from '@wonderframe/core'
import { NarrationScript } from '@wonderframe/core'
import { ProductionSchema, WordsSchema, type Production, type Words } from '@wonderframe/core/production'
import { EstimateProvider } from '../narration/estimate'
import { workspace } from '../workspace'

/** A video's folder: its shots, words, facts and, once recorded, its voice. */
export class ProductionFolder {
  readonly path: string

  constructor(
    readonly id: string,
    private readonly language = 'en',
  ) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" is not a production id`)
    this.path = join(workspace.productions, id)
  }

  async production(): Promise<Production> {
    const module: { default: unknown } = await import(pathToFileURL(join(this.path, 'production.ts')).href)
    const production = ProductionSchema.parse(module.default)
    if (production.id !== this.id) throw new Error(`productions/${this.id} declares itself "${production.id}"`)
    return production
  }

  async words(): Promise<Words> {
    return WordsSchema.parse(JSON.parse(await readFile(join(this.path, 'words', `${this.language}.json`), 'utf8')))
  }

  async facts(): Promise<FactSheet> {
    return FactSheetSchema.parse(JSON.parse(await readFile(join(this.path, 'facts.json'), 'utf8')))
  }

  /** The recorded voice where there is one; otherwise honest silence with estimated timing. */
  async speech(production: Production, words: Words): Promise<Record<string, SceneSpeechData>> {
    const recorded = await readFile(join(this.path, 'narration.json'), 'utf8').then(
      (text) => NarrationTrackSchema.parse(JSON.parse(text)).scenes,
      () => ({}) as Record<string, SceneSpeechData>,
    )
    const speech: Record<string, SceneSpeechData> = {}
    for (const { say } of production.shots) {
      const text = new NarrationScript(words[say] ?? '').spokenText
      const take = recorded[say]
      if (take?.text === text) {
        speech[say] = take
      } else if (text) {
        const { characterStartSeconds, characterEndSeconds } = await new EstimateProvider().speak({ text, previousText: '', nextText: '' })
        speech[say] = {
          text,
          requestHash: 'estimate',
          audioFile: null,
          durationSeconds: characterEndSeconds.at(-1) ?? 0,
          characterStartSeconds: [...characterStartSeconds],
          characterEndSeconds: [...characterEndSeconds],
        }
      }
    }
    return speech
  }
}
