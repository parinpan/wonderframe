import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { WorkFolder } from '@wonderframe/cache'
import type { Project, Words } from '@wonderframe/core'
import { ProjectFolder, spokenLines } from './project-folder'
import { Studio, type StudioPlaces } from './studio'

export interface JobTime {
  readonly job: string
  readonly seconds: number
}

const MS_IN_SECOND = 1000

/**
 * Times whole jobs the way a person meets them: with nothing made yet, with nothing changed, and after
 * one word changed. Works in empty folders of its own, so the project's cache neither helps nor suffers.
 */
export async function timeJobs(folder: ProjectFolder, project: Project, places: StudioPlaces): Promise<JobTime[]> {
  const cacheFolder = await (await WorkFolder.create(join(places.cacheFolder, 'timings'))).folder('timing')
  const emptyStudio = (name: string, from = folder) => {
    const own = join(cacheFolder, name)
    return new Studio(from, project, { ...places, cacheFolder: own, outputFolder: own })
  }
  const studio = emptyStudio('one')
  const edited = emptyStudio('one', await RewordedFolder.of(folder, project.language))
  const jobs: readonly (readonly [string, () => Promise<unknown>])[] = [
    ['compile', () => studio.compile()],
    ['survey, cold', () => studio.survey()],
    ['survey, warm', () => studio.survey()],
    ['storyboard, cold', () => emptyStudio('another').storyboard()],
    ['storyboard, surveyed', () => studio.storyboard()],
    ['storyboard, warm', () => studio.storyboard()],
    ['storyboard, one more word', () => edited.storyboard()],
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
