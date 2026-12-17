import { join } from 'node:path'
import type { Compositor } from '@wonderframe/core'
import { z } from 'zod'
import { RemotionSession } from './compositor'

export type { CaptionsProps, LabelsProps, Skin } from './skin'

const ID = 'compositor-remotion'
/** What a profile puts under `looks['compositor-remotion']`: the module whose default export is its `Skin`. */
const LookSchema = z.strictObject({ skin: z.string() })

export function remotion(): Compositor {
  return {
    id: ID,
    start({ cacheFolder, profile }) {
      const look = LookSchema.safeParse(profile.looks[ID])
      if (!look.success) throw new Error(`the profile "${profile.id}" does not say how it looks in ${ID}`)
      return new RemotionSession(join(cacheFolder, 'stages'), look.data.skin)
    },
  }
}
