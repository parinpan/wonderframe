import type { Players } from '../player'
import { FramesPlayer } from './frames'
import { StillPlayer } from './still'

/** What this compositor shows by itself. `index.ts` beside this folder says the same to the engine. */
export const OWN_PLAYERS: Players = { frames: FramesPlayer, still: StillPlayer }
