import { join } from 'node:path'
import { removeWorkFolders } from '@wonderframe/cache'
import { ProjectFolder, Studio } from '@wonderframe/cli'
import type { Profile } from '@wonderframe/core'
import { afterAll, expect, test } from 'vitest'
import { exists, livingProjects, packages, ROOT } from './repository'

/*
 * The real thing, not stand-ins: every living project, through its own renderer, in every profile.
 * Surveys are cached by content, so this starts a renderer only when something that matters has changed.
 */

const RENDERER_TIMEOUT_MS = 180_000
const BLENDER = process.env.BLENDER_PATH || '/Applications/Blender.app/Contents/MacOS/Blender'

const all = await packages()
afterAll(removeWorkFolders)

/** Null when the film is clear in this look, otherwise why it is not. */
async function objection(id: string, profileName: string): Promise<string | null> {
  const { default: profile } = (await import(profileName)) as { default: Profile }
  const folder = new ProjectFolder(id)
  const studio = new Studio(
    folder,
    { ...(await folder.project()), profile },
    {
      root: ROOT,
      cacheFolder: join(ROOT, '.wonderframe', id),
      outputFolder: join(ROOT, 'out', id),
    },
  )
  return studio.survey().then(
    () => null,
    (error: unknown) => String(error),
  )
}

test.skipIf(!(await exists(BLENDER)))(
  'every project is clear in its own look, and at least one is clear in another without being changed',
  async () => {
    const profiles = all.filter(({ layer }) => layer === 'profiles')
    const looksPerProject: number[] = []
    for (const id of await livingProjects(all)) {
      const own = (await new ProjectFolder(id).project()).profile.id
      const objections = new Map<string, string | null>()
      for (const { folder, name } of profiles) objections.set(folder, await objection(id, name))
      expect(objections.get(own), `${id} in ${own}`).toBeNull()
      looksPerProject.push([...objections.values()].filter((why) => why === null).length)
    }
    expect(Math.max(...looksPerProject)).toBeGreaterThan(1)
  },
  RENDERER_TIMEOUT_MS,
)
