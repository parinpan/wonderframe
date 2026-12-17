import { typedShot } from '@wonderframe/core/production'
import type { LibraryNames } from './names.generated'

export { annotate, at, attend, moveCamera, production, reveal, run } from '@wonderframe/core/production'

/** Declares a shot using only names the library publishes. */
export const shot = typedShot<LibraryNames>()
