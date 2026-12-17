import type { Rectangle } from '@wonderframe/core'
import { Img } from 'remotion'
import type { PlayerProps } from '../player'

/** One picture throughout, where its kind of layer put it. */
export function StillPlayer({ data, fileAt }: PlayerProps) {
  const { file, ...place } = data as Rectangle & { readonly file: string }
  return <Img src={fileAt(file)} style={{ position: 'absolute', maxWidth: 'none', ...place }} />
}
