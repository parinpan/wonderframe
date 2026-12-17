import type { DrawnLayer, Mask, Style } from '@wonderframe/core'
import type { CSSProperties } from 'react'
import { Img, staticFile } from 'remotion'
import type { Players } from './player'

interface LayersProps {
  readonly shot: string
  readonly layers: readonly DrawnLayer[]
  /** Within the shot. */
  readonly frame: number
  readonly style: Style
  readonly players: Players
}

/** Every layer of one shot on one frame, from back to front. */
export function Layers({ shot, layers, frame, style, players }: LayersProps) {
  return layers.map(({ name, area, mask, opacity, source }) => {
    const Player = players[source.player]
    if (!Player) throw new Error(`no player "${source.player}" was bundled`)
    const { width, height } = area
    const fileAt = (file: string) => staticFile(servedName(shot, name, file))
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

/** What a mask's own picture is called among the files of its layer. Its ending says what it is. */
export function maskFile(picture: string): string {
  return `mask${/\.[a-z]+$/.exec(picture)?.[0] ?? ''}`
}

/** Where a layer's file is, from the served folder. */
export function servedName(shot: string, layer: string, file: string): string {
  return `${shot}/${layer}/${file}`
}

/** A mask is also drawn out of sight, because only an `Img` makes a frame wait until its picture is there. */
function maskStyle(mask: Mask | null, fileAt: (name: string) => string): CSSProperties {
  if (!mask) return {}
  if ('picture' in mask) return { maskImage: `url("${fileAt(maskFile(mask.picture))}")`, maskSize: '100% 100%' }
  return mask.shape === 'ellipse' ? { clipPath: 'ellipse(50% 50%)' } : { borderRadius: mask.cornerPx }
}
