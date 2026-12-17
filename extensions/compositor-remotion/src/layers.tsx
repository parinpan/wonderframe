import type { FilmStyle, Mask } from '@wonderframe/core'
import type { CSSProperties } from 'react'
import { Img, staticFile } from 'remotion'
import type { Players } from './player'
import { maskFile, type ServedLayer, sourceFile } from './served'

interface LayersProps {
  readonly layers: readonly ServedLayer[]
  /** Within the shot. */
  readonly frame: number
  readonly style: FilmStyle
  readonly players: Players
}

/** Every layer of one shot on one frame, from back to front. */
export function Layers({ layers, frame, style, players }: LayersProps) {
  return layers.map((layer) => {
    const { name, area, mask, opacity, source, standing } = layer
    // Only in a preview, which says so on top.
    if (standing?.[frame] === 'none') return null
    const Player = players[source.player]
    if (!Player) throw new Error(`no player "${source.player}" was bundled`)
    const { width, height } = area
    const maskPicture = mask && 'picture' in mask ? staticFile(maskFile(layer, mask.picture)) : undefined
    return (
      <div
        key={name}
        style={{
          position: 'absolute',
          overflow: 'hidden',
          // Otherwise a player could put part of itself over the layers in front of it.
          isolation: 'isolate',
          ...area,
          opacity: opacity[frame] ?? 1,
          ...maskStyle(mask, maskPicture),
        }}
      >
        <Player
          data={source.data}
          frame={frame}
          size={{ width, height }}
          style={style}
          fileAt={(file) => staticFile(sourceFile(layer, file))}
        />
        {maskPicture && <Img src={maskPicture} style={{ display: 'none' }} />}
      </div>
    )
  })
}

/** A mask is also drawn out of sight, because only an `Img` makes a frame wait until its picture is there. */
function maskStyle(mask: Mask | null, picture: string | undefined): CSSProperties {
  if (!mask) return {}
  if ('picture' in mask) return { maskImage: `url("${picture}")`, maskSize: '100% 100%' }
  return mask.shape === 'ellipse' ? { clipPath: 'ellipse(50% 50%)' } : { borderRadius: mask.cornerPx }
}
