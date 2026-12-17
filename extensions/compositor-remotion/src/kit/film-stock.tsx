import type { Style } from '@wonderframe/core'
import { AbsoluteFill, useCurrentFrame } from 'remotion'

/** Opacities. */
export interface FilmStockLook {
  readonly grain: number
  readonly vignette: number
}

/** Grain and vignette over every plate, so separately rendered shots share one film stock. */
export function FilmStock({ style, look }: { style: Style; look: FilmStockLook }) {
  const frame = useCurrentFrame()
  return (
    <>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 78% 70% at 50% 48%, transparent 55%, ${style.colour.ink})`,
          opacity: look.vignette,
        }}
      />
      <AbsoluteFill style={{ mixBlendMode: 'overlay', opacity: look.grain }}>
        <svg width="100%" height="100%">
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" seed={frame} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
    </>
  )
}
