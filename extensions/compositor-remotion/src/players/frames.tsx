import { type FramesShown, plateName } from '@wonderframe/core'
import { Img } from 'remotion'
import type { PlayerProps } from '../player'

/** One numbered picture for each frame, or whichever it is told to show. */
export function FramesPlayer({ data, frame, fileAt }: PlayerProps) {
  const told = data as FramesShown | null
  const file = told ? told.shown[frame] : plateName(frame)
  return file ? <Img src={fileAt(file)} style={{ width: '100%', height: '100%' }} /> : null
}
