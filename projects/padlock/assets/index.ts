import { type AssetPack, typedShot } from '@wonderframe/core'
import type { AssetNames } from './names.generated'

export const padlockAssets: AssetPack = { id: 'padlock_assets', path: import.meta.dirname }

/** A shot that may only name what this project's assets publish. */
export const shot = typedShot<AssetNames>()
