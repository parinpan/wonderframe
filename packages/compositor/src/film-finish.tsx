import type { Profile } from '@wonderframe/core/production'
import { AbsoluteFill, useCurrentFrame } from 'remotion'

/** Grain and vignette over every plate, so separately rendered shots share one film stock. */
export function FilmFinish({ profile: { colour, finish } }: { profile: Profile }) {
  const frame = useCurrentFrame()
  return (
    <>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 78% 70% at 50% 48%, transparent 55%, ${colour.ink})`,
          opacity: finish.vignette,
        }}
      />
      <AbsoluteFill style={{ mixBlendMode: 'overlay', opacity: finish.grain * 4 }}>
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
