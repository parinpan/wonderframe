import { resolve } from 'node:path'
import { partOf, type Renderer } from '@wonderframe/core'
import { STAGE } from '@wonderframe/standard'
import { BlenderRenderer, MODEL, PYTHON } from './blender-renderer'
import { FRAMES } from './kept-pictures'
import { BlenderLook, BlenderLookSchema } from './look'

export { BlenderRenderer } from './blender-renderer'
export { BlenderLook, BlenderLookSchema } from './look'

const ID = 'renderer-blender'
const ENGINE = resolve(import.meta.dirname, '../blender')
/** Where the macOS installer puts it. Anywhere else, set BLENDER_PATH. */
const USUAL_PLACE = '/Applications/Blender.app/Contents/MacOS/Blender'

const blender: Renderer = {
  id: ID,
  draws: [STAGE],
  player: FRAMES,
  reads: [PYTHON, MODEL],
  start({ root, cacheFolder, profile, profileFolder, owners }) {
    const look = new BlenderLook(profile.id, partOf(profile, ID, BlenderLookSchema), profileFolder)
    const blenderPath = process.env.BLENDER_PATH || USUAL_PLACE
    return new BlenderRenderer({ blenderPath, root, enginePath: ENGINE, cacheFolder, owners, look })
  },
}

export default blender
