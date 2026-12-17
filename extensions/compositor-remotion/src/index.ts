import { join } from 'node:path'
import type { Compositor } from '@wonderframe/core'
import { z } from 'zod'
import { RemotionSession } from './compositor'

export type { Player, PlayerProps } from './player'
export type { CaptionsProps, LabelsProps, Skin, TitlesProps } from './skin'

const ID = 'compositor-remotion'
/** What a profile puts under `looks['compositor-remotion']`: the module whose default export is its `Skin`. */
const LookSchema = z.strictObject({ skin: z.string() })

const remotion: Compositor = {
  id: ID,
  /** `players/index.ts` has them. Naming them here keeps a browser's code out of the engine's own process. */
  plays: ['frames', 'still'],
  start({ cacheFolder, profile }) {
    const look = LookSchema.safeParse(profile.looks[ID])
    if (!look.success) throw new Error(`the profile "${profile.id}" does not say how it looks in ${ID}`)
    return new RemotionSession(join(cacheFolder, 'stages'), look.data.skin)
  },
}

export default remotion
