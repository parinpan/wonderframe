import { palette, typography } from '@wonderframe/style'
import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill } from 'remotion'

const MARGIN = 84

const text: CSSProperties = {
  fontFamily: `"${typography.family}"`,
  color: palette.chalk,
  lineHeight: 1.1,
  letterSpacing: '-0.01em',
}

export function Backdrop() {
  return (
    <AbsoluteFill
      style={{ background: `radial-gradient(ellipse 90% 90% at 50% 38%, ${palette.petrol}, ${palette.ink})` }}
    />
  )
}

/** Small print that says what a picture bends or leaves out. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        ...text,
        position: 'absolute',
        right: MARGIN,
        top: MARGIN,
        textAlign: 'right',
        fontSize: typography.notePx,
        letterSpacing: 0,
        color: palette.fog,
      }}
    >
      {children}
    </div>
  )
}

export function Heading({ children, shown }: { children: ReactNode; shown: number }) {
  return (
    <div
      style={{
        ...text,
        position: 'absolute',
        left: MARGIN,
        top: MARGIN,
        fontSize: typography.readoutPx,
        fontWeight: 650,
        opacity: shown,
      }}
    >
      {children}
    </div>
  )
}

/** A changing number worth watching, centred on a point. */
export function Readout({ x, y, children, shown }: { x: number; y: number; children: ReactNode; shown: number }) {
  return (
    <div
      style={{
        ...text,
        position: 'absolute',
        left: x,
        top: y,
        transform: 'translate(-50%, -50%)',
        fontSize: typography.readoutPx,
        fontWeight: 650,
        color: palette.brass,
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        opacity: shown,
      }}
    >
      {children}
    </div>
  )
}

/** A label centred on a projected point. */
export function Label({
  at,
  children,
  shown = 1,
}: {
  at: { readonly x: number; readonly y: number }
  children: ReactNode
  shown?: number
}) {
  return (
    <div
      style={{
        ...text,
        position: 'absolute',
        left: at.x,
        top: at.y,
        transform: 'translate(-50%, -50%)',
        fontSize: typography.labelPx,
        fontWeight: 550,
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        opacity: shown,
      }}
    >
      {children}
    </div>
  )
}

/** The house framing device: a rounded viewfinder with brass corners. */
export function Viewfinder({
  x,
  y,
  size,
  caption,
  children,
}: {
  x: number
  y: number
  size: number
  caption: string
  children: ReactNode
}) {
  const corner = 46
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: size }}>
      <div
        style={{
          position: 'relative',
          width: size,
          height: size,
          borderRadius: corner,
          overflow: 'hidden',
          background: palette.ink,
        }}
      >
        {children}
      </div>
      <svg width={size} height={size} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {[0, 90, 180, 270].map((degrees) => (
          <path
            key={degrees}
            d={`M 0 ${corner * 2} V ${corner} A ${corner} ${corner} 0 0 1 ${corner} 0 H ${corner * 2}`}
            transform={`rotate(${degrees} ${size / 2} ${size / 2})`}
            fill="none"
            stroke={palette.brass}
            strokeWidth={8}
            strokeLinecap="round"
          />
        ))}
      </svg>
      <div style={{ ...text, marginTop: 24, textAlign: 'center', fontSize: typography.labelPx, fontWeight: 550 }}>
        {caption}
      </div>
    </div>
  )
}

export function Caption({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        ...text,
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 50,
        textAlign: 'center',
        fontSize: typography.captionPx,
        fontWeight: 600,
        textShadow: `0 2px 18px ${palette.ink}, 0 0 4px ${palette.ink}`,
      }}
    >
      {children}
    </div>
  )
}

export function Title({ children, tagline, shown }: { children: ReactNode; tagline?: string; shown: number }) {
  return (
    <div style={{ ...text, position: 'absolute', left: 0, right: 0, top: 236, textAlign: 'center', opacity: shown }}>
      <div style={{ fontSize: typography.titlePx, fontWeight: 750, letterSpacing: '-0.03em' }}>{children}</div>
      {tagline && (
        <div style={{ marginTop: 18, fontSize: typography.taglinePx, color: palette.brass }}>{tagline}</div>
      )}
    </div>
  )
}
