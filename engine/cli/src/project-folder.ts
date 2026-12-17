import { access, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  type Cut,
  estimateSpeech,
  FormatSchema,
  missingChoices,
  NarrationScript,
  type NarrationTrack,
  NarrationTrackSchema,
  type Production,
  ProductionSchema,
  type Profile,
  ProfileSchema,
  type Project,
  type SceneSpeechData,
  type Words,
  WordsSchema,
} from '@wonderframe/core'
import { workspace } from './workspace'

/** A project's folder: its choices, its shots, its words and, once recorded, its voice. */
export class ProjectFolder {
  readonly path: string

  constructor(
    readonly id: string,
    root: string = workspace.projects,
  ) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" is not a project id`)
    this.path = join(root, id)
  }

  /** What the project chose. Anything it left out is an error, never a default. */
  async project(): Promise<Project> {
    const file = join(this.path, 'project.ts')
    if (!(await exists(file))) throw new Error(`projects/${this.id} has no project.ts, so nothing says how to make it`)
    const project = (await defaultExportOf(file)) as Partial<Project>
    const problems = missingChoices(project)
    if (problems.length > 0) throw new Error(`projects/${this.id}/project.ts is unfinished: ${problems.join('; ')}`)
    const complete = project as Project
    if (complete.id !== this.id) throw new Error(`projects/${this.id} calls itself "${complete.id}"`)
    return {
      ...complete,
      profile: ProfileSchema.parse(complete.profile),
      format: FormatSchema.parse(complete.format),
    }
  }

  async production(): Promise<Production> {
    const production = ProductionSchema.parse(await defaultExportOf(join(this.path, 'production.ts')))
    if (production.id !== this.id) throw new Error(`projects/${this.id} declares a film called "${production.id}"`)
    return production
  }

  async words(language: string): Promise<Words> {
    return WordsSchema.parse(await this.readJson(join('words', `${language}.json`)))
  }

  /** The recorded voice where there is one; otherwise honest silence with estimated timing. */
  async speech(
    production: Production,
    words: Words,
    pace: Profile['speech'],
  ): Promise<Record<string, SceneSpeechData>> {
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
      .map(({ scene }) => `${scene.id}: its words do not match any recorded take`)
  }

  async narration(): Promise<NarrationTrack | undefined> {
    if (!(await exists(join(this.path, 'narration.json')))) return undefined
    return NarrationTrackSchema.parse(await this.readJson('narration.json'))
  }

  saveNarration(track: NarrationTrack): Promise<void> {
    return writeFile(join(this.path, 'narration.json'), `${JSON.stringify(track)}\n`)
  }

  private async readJson(name: string): Promise<unknown> {
    return JSON.parse(await readFile(join(this.path, name), 'utf8'))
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
    .map((key) => ({ key, text: new NarrationScript(words[key] ?? '').spokenText }))
    .filter(({ text }) => text !== '')
}

async function defaultExportOf(file: string): Promise<unknown> {
  const module: { default: unknown } = await import(pathToFileURL(file).href)
  return module.default
}

function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  )
}
