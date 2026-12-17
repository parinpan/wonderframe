import { resolve } from 'node:path'
import type { Renderer } from '@wonderframe/core'
import { STAGE } from '@wonderframe/standard'
import { z } from 'zod'
import { BlenderRenderer } from './blender-renderer'
import { FRAMES } from './kept-pictures'

export { BlenderRenderer } from './blender-renderer'

const ID = 'renderer-blender'
/** What a profile puts under `looks['renderer-blender']`: a folder, and the Python package in it with a `Look`. */
const LookSchema = z.strictObject({ path: z.string(), package: z.string() })

const ENGINE = resolve(import.meta.dirname, '../blender')
/** Where the macOS installer puts it. Anywhere else, set BLENDER_PATH. */
const USUAL_PLACE = '/Applications/Blender.app/Contents/MacOS/Blender'

const blender: Renderer = {
  id: ID,
  draws: [STAGE],
  player: FRAMES,
  start({ root, cacheFolder, profile, assets }) {
    const look = LookSchema.safeParse(profile.looks[ID])
    if (!look.success) throw new Error(`the profile "${profile.id}" does not say how it looks in ${ID}`)
    const blenderPath = process.env.BLENDER_PATH || USUAL_PLACE
    return new BlenderRenderer({ blenderPath, root, enginePath: ENGINE, cacheFolder, assets, look: look.data })
  },
}

export default blender
