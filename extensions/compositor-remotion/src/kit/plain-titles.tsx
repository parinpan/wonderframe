import { interpolate } from 'remotion'
import type { TitlesProps } from '../skin'

export interface TitleLook {
  readonly enterSeconds: number
  readonly leaveSeconds: number
  readonly letterSpacing: string
}

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Words on their own, which fade in and out where they stand. */
export function PlainTitles({ titles, style, frame, look }: TitlesProps & { look: TitleLook }) {
  const { type, colour, format } = style
  return titles.map(({ title, lines, left, top, width, height }) => {
    const { startFrame, endFrame, text } = title
    const entering = [startFrame, startFrame + Math.max(1, look.enterSeconds * format.fps)]
    const leaving = [endFrame - Math.max(1, look.leaveSeconds * format.fps), endFrame]
    const opacity = interpolate(frame, entering, [0, 1], CLAMP) * interpolate(frame, leaving, [1, 0], CLAMP)
    if (frame < startFrame || frame >= endFrame) return null
    return (
      <div
        key={`${text} ${startFrame}`}
        style={{
          position: 'absolute',
          left,
          top,
          width,
          height,
          textAlign: 'center',
          whiteSpace: 'pre',
          fontFamily: `"${type.family}"`,
          fontSize: type.titles?.px,
          fontWeight: type.titles?.weight,
          lineHeight: type.titles?.lineHeight,
          letterSpacing: look.letterSpacing,
          color: colour.paper,
          opacity,
        }}
      >
        {lines.join('\n')}
      </div>
    )
  })
}
