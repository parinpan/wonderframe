import { join, resolve } from 'node:path'
import { type Compositor, partOf } from '@wonderframe/core'
import { z } from 'zod'
import { RemotionSession } from './compositor'

export type { Player, PlayerProps } from './player'
export type { CaptionsProps, LabelsProps, Skin, TitlesProps } from './skin'

const ID = 'compositor-remotion'
/** What a profile says under `extensions`: the file whose default export is its `Skin`. */
const LookSchema = z.strictObject({ skin: z.string().startsWith('./') })

const remotion: Compositor = {
  id: ID,
  /** `players/index.ts` has them. Naming them here keeps a browser's code out of the engine's own process. */
  plays: ['frames', 'still'],
  start({ root, cacheFolder, profile, profileFolder }) {
    const { skin } = partOf(profile, ID, LookSchema)
    return new RemotionSession(join(cacheFolder, 'stages'), resolve(profileFolder, skin), root)
  },
}

export default remotion
