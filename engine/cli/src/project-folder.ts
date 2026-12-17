import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  type Cut,
  estimateSpeech,
  type GivenFile,
  lookUp,
  NarrationScript,
  type NarrationTrack,
  NarrationTrackSchema,
  type Production,
  ProductionSchema,
  type ProjectChoices,
  ProjectSchema,
  type SceneSpeechData,
  type Style,
  type Words,
  WordsSchema,
} from '@wonderframe/core'
import { readData } from './data-file'
import { exists } from './exists'
import { workspace } from './workspace'

/** A project's folder: its choices, its shots, its words and, once recorded, its voice. */
export class ProjectFolder {
  readonly path: string

  constructor(
    readonly id: string,
    root: string = workspace.projects,
    /** What `wf` calls it, which for a profile's own film begins with the profile. */
    readonly called: string = id,
  ) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" is not a project id`)
    this.path = join(root, id)
  }

  /** What the project chose, by name. Anything it left out is an error, never a default. */
  async choices(): Promise<ProjectChoices> {
    const file = join(this.path, 'project.json')
    if (!(await exists(file))) throw new Error(`${this.path} has no project.json, so nothing says how to make it`)
    const choices = await readData(file, ProjectSchema)
    if (choices.id !== this.id) throw new Error(`${this.path} calls itself "${choices.id}"`)
    return choices
  }

  async production(): Promise<Production> {
    const production = await readData(join(this.path, 'production.json'), ProductionSchema)
    if (production.id !== this.id) throw new Error(`${this.path} declares a film called "${production.id}"`)
    return production
  }

  words(language: string): Promise<Words> {
    return readData(join(this.path, 'words', `${language}.json`), WordsSchema)
  }

  /** The recorded voice where there is one; otherwise honest silence with estimated timing. */
  async speech(production: Production, words: Words, pace: Style['speech']): Promise<Record<string, SceneSpeechData>> {
    const recorded = (await this.narration())?.scenes ?? {}
    const speech: Record<string, SceneSpeechData> = {}
    for (const { key, text } of spokenLines(production, words)) {
      const take = recorded[key]
      speech[key] = take?.text === text ? take : estimateSpeech(text, pace)
    }
    return speech
  }

  /** Shots left silent in a film that has a recorded voice, usually because their words changed. */
  async unvoicedShots({ shots }: Cut): Promise<string[]> {
    const takes = Object.values((await this.narration())?.scenes ?? {})
    if (!takes.some(({ audioFile }) => audioFile !== null)) return []
    return shots
      .filter(({ speech }) => speech?.audioFile === null)
      .map(({ id }) => `${id}: its words do not match any recorded take`)
  }

  async narration(): Promise<NarrationTrack | undefined> {
    if (!(await exists(join(this.path, 'narration.json')))) return undefined
    return readData(join(this.path, 'narration.json'), NarrationTrackSchema)
  }

  /** Pictures and other files of the film's own, by the path that the film gives. */
  async files(paths: readonly string[]): Promise<Record<string, GivenFile>> {
    const read = paths.map(async (name) => {
      const path = join(this.path, name)
      const bytes = await readFile(path).catch(() => undefined)
      if (!bytes) throw new Error(`${this.path} has no file "${name}"`)
      return [name, { path, bytes }] as const
    })
    return Object.fromEntries(await Promise.all(read))
  }

  saveNarration(track: NarrationTrack): Promise<void> {
    return writeFile(join(this.path, 'narration.json'), `${JSON.stringify(track)}\n`)
  }
}

export interface SpokenLine {
  readonly key: string
  readonly text: string
}

/** What is said, in order, each line once. */
export function spokenLines({ shots }: Production, words: Words): SpokenLine[] {
  const keys = new Set(shots.flatMap(({ say }) => say ?? []))
  return [...keys]
    .map((key) => ({ key, text: new NarrationScript(lookUp(words, key) ?? '').spokenText }))
    .filter(({ text }) => text !== '')
}
