import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { WorkFolder } from '@wonderframe/cache'
import type { Production, Project, Words } from '@wonderframe/core'
import { ProjectFolder, spokenLines } from './project-folder'
import { Studio, type StudioPlaces } from './studio'

export interface JobTime {
  readonly job: string
  readonly seconds: number
}

const MS_IN_SECOND = 1000
const SLOWER_SECONDS = 0.05

/**
 * Times whole jobs the way a person meets them: with nothing made yet, with nothing changed, and after
 * one thing changed. Works in empty folders of its own, so the project's cache neither helps nor suffers.
 */
export async function timeJobs(folder: ProjectFolder, project: Project, places: StudioPlaces): Promise<JobTime[]> {
  const cacheFolder = await (await WorkFolder.create(join(places.cacheFolder, 'timings'))).folder('timing')
  const studioIn = (name: string, from = folder, chosen = project) => {
    const own = join(cacheFolder, name)
    return new Studio(from, chosen, { ...places, cacheFolder: own, outputFolder: own })
  }
  const studio = studioIn('one')
  const reworded = studioIn('one', await RewordedFolder.of(folder, project.language))
  const slowed = studioIn('one', new SlowedFolder(folder))
  const recoloured = studioIn('one', folder, inAnotherColour(project))
  const jobs: readonly (readonly [string, () => Promise<unknown>])[] = [
    ['compile', () => studio.compile()],
    ['survey, cold', () => studio.survey()],
    ['survey, warm', () => studio.survey()],
    ['check, warm', () => studio.check()],
    ['storyboard, cold', () => studioIn('another').storyboard()],
    ['storyboard, surveyed', () => studio.storyboard()],
    ['storyboard, warm', () => studio.storyboard()],
    ['check, one more word', () => reworded.check()],
    ['storyboard, one more word', () => reworded.storyboard()],
    ['storyboard, one slower movement', () => slowed.storyboard()],
    ['storyboard, words in another colour', () => recoloured.storyboard()],
  ]
  try {
    const times: JobTime[] = []
    for (const [job, work] of jobs) {
      const began = performance.now()
      await work()
      times.push({ job, seconds: Number(((performance.now() - began) / MS_IN_SECOND).toFixed(2)) })
    }
    return times
  } finally {
    await rm(cacheFolder, { recursive: true })
  }
}

/** The same project with one more word at its end, without touching its files. */
class RewordedFolder extends ProjectFolder {
  private constructor(
    folder: ProjectFolder,
    private readonly line: string,
  ) {
    super(folder.id, dirname(folder.path))
  }

  static async of(folder: ProjectFolder, language: string): Promise<RewordedFolder> {
    const last = spokenLines(await folder.production(), await folder.words(language)).at(-1)
    if (!last) throw new Error(`${folder.id} says nothing, so there is no word to change`)
    return new RewordedFolder(folder, last.key)
  }

  override async words(language: string): Promise<Words> {
    const words = await super.words(language)
    return { ...words, [this.line]: `${words[this.line]} Again.` }
  }
}

/** The same project with its first movement a little slower. */
class SlowedFolder extends ProjectFolder {
  constructor(folder: ProjectFolder) {
    super(folder.id, dirname(folder.path))
  }

  override async production(): Promise<Production> {
    const production = structuredClone(await super.production())
    for (const { actions } of production.shots.flatMap(({ beats }) => beats)) {
      const movement = actions.find(({ verb }) => verb === 'run')
      if (movement?.verb !== 'run') continue
      movement.seconds = Number(movement.seconds ?? 0) + SLOWER_SECONDS
      return production
    }
    throw new Error(`${this.id} has no movement to slow`)
  }
}

/** Dark and light change places, which no 3D picture depends on. */
function inAnotherColour(project: Project): Project {
  const { profile } = project
  if (!profile.colour) throw new Error(`the profile "${profile.id}" has no colours to exchange`)
  const { ink, paper } = profile.colour
  return { ...project, profile: { ...profile, colour: { ...profile.colour, ink: paper, paper: ink } } }
}
