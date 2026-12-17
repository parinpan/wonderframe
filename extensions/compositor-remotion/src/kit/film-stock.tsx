import type { FilmStyle } from '@wonderframe/core'
import { AbsoluteFill, useCurrentFrame } from 'remotion'

export interface FilmStockLook {
  readonly grain: {
    readonly opacity: number
    /** How fine it is: changes for each pixel. */
    readonly frequency: number
    /** Layers of ever finer grain. */
    readonly octaves: number
  }
  readonly vignette: {
    readonly opacity: number
    /** The ellipse it darkens towards, in percent of the picture. */
    readonly width: number
    readonly height: number
    readonly middle: number
    /** How much of the way out stays clear, in percent. */
    readonly clear: number
  }
}

/** Grain and vignette over every plate, so separately rendered shots share one film stock. */
export function FilmStock({ style, look }: { style: FilmStyle; look: FilmStockLook }) {
  const frame = useCurrentFrame()
  const { grain, vignette } = look
  const ellipse = `ellipse ${vignette.width}% ${vignette.height}% at 50% ${vignette.middle}%`
  return (
    <>
      <AbsoluteFill
        style={{
          background: `radial-gradient(${ellipse}, transparent ${vignette.clear}%, ${style.colour.ink})`,
          opacity: vignette.opacity,
        }}
      />
      <AbsoluteFill style={{ mixBlendMode: 'overlay', opacity: grain.opacity }}>
        <svg width="100%" height="100%">
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency={grain.frequency} numOctaves={grain.octaves} seed={frame} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
    </>
  )
}
