import type { Mask, Style } from '@wonderframe/core'
import type { CSSProperties } from 'react'
import { Img, staticFile } from 'remotion'
import type { Players } from './player'
import { maskFile, type ServedLayer } from './served'

interface LayersProps {
  readonly layers: readonly ServedLayer[]
  /** Within the shot. */
  readonly frame: number
  readonly style: Style
  readonly players: Players
}

/** Every layer of one shot on one frame, from back to front. */
export function Layers({ layers, frame, style, players }: LayersProps) {
  return layers.map(({ name, folder, area, mask, opacity, source }) => {
    const Player = players[source.player]
    if (!Player) throw new Error(`no player "${source.player}" was bundled`)
    const { width, height } = area
    const fileAt = (file: string) => staticFile(`${folder}/${file}`)
    return (
      <div
        key={name}
        style={{
          position: 'absolute',
          overflow: 'hidden',
          ...area,
          opacity: opacity[frame] ?? 1,
          ...maskStyle(mask, fileAt),
        }}
      >
        <Player data={source.data} frame={frame} size={{ width, height }} style={style} fileAt={fileAt} />
        {mask && 'picture' in mask && <Img src={fileAt(maskFile(mask.picture))} style={{ display: 'none' }} />}
      </div>
    )
  })
}

/** A mask is also drawn out of sight, because only an `Img` makes a frame wait until its picture is there. */
function maskStyle(mask: Mask | null, fileAt: (name: string) => string): CSSProperties {
  if (!mask) return {}
  if ('picture' in mask) return { maskImage: `url("${fileAt(maskFile(mask.picture))}")`, maskSize: '100% 100%' }
  return mask.shape === 'ellipse' ? { clipPath: 'ellipse(50% 50%)' } : { borderRadius: mask.cornerPx }
}
