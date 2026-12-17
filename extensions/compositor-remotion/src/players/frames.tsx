import { plateName } from '@wonderframe/core'
import { Img } from 'remotion'
import type { PlayerProps } from '../player'

/** One numbered picture for each frame. */
export function FramesPlayer({ frame, fileAt }: PlayerProps) {
  return <Img src={fileAt(plateName(frame))} style={{ width: '100%', height: '100%' }} />
}
