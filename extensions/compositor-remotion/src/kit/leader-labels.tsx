import type { Edges, FilmStyle, LabelBox } from '@wonderframe/core'
import { type EasingFunction, interpolate } from 'remotion'
import type { LabelsProps } from '../skin'
import { type Shadow, textShadow } from './shadow'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const TEXT_ALIGN = { left: 'right', right: 'left', above: 'center', below: 'center' } as const

/** Sizes are for the reference picture. */
export interface LeaderLook {
  readonly enterSeconds: number
  readonly leaveSeconds: number
  /** How it arrives. It leaves at an even pace. */
  readonly easing: EasingFunction
  /** Between the words and the line. */
  readonly gapPx: number
  readonly linePx: number
  readonly dotPx: number
  readonly letterSpacing: string
  readonly shadows: readonly Shadow[]
  /** How far the line's own dark edge reaches. */
  readonly lineShadowPx: number
}

interface LabelProps {
  readonly box: LabelBox
  /** Where the thing it names is on this frame. */
  readonly subject: Edges
  readonly style: FilmStyle
  readonly look: LeaderLook
  readonly frame: number
}

/** Words beside a thing, tied to it by a thin line that follows it. */
export function LeaderLabels({ labels, style, frame, look }: LabelsProps & { look: LeaderLook }) {
  return labels.map((box) => {
    const { target, text, startFrame } = box.label
    const subject = box.subject[frame - startFrame]
    if (!subject) return null
    const key = `${target} ${text} ${startFrame}`
    return <Label key={key} box={box} subject={subject} style={style} look={look} frame={frame} />
  })
}

function Label({ box, subject, style, look, frame }: LabelProps) {
  const { label, lines, left, top, width, height } = box
  const { startFrame, endFrame, side } = label
  const { type, colour, format } = style
  const entering = Math.round(look.enterSeconds * format.fps)
  const leaving = Math.round(look.leaveSeconds * format.fps)
  const arrival = interpolate(frame, [startFrame, startFrame + entering], [0, 1], {
    ...CLAMP,
    easing: look.easing,
  })
  const departure = interpolate(frame, [endFrame - leaving, endFrame], [1, 0], CLAMP)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: arrival * departure }}>
      <Leader box={box} subject={subject} style={style} look={look} arrival={arrival} />
      <div
        style={{
          position: 'absolute',
          left,
          top,
          width,
          height,
          textAlign: TEXT_ALIGN[side],
          whiteSpace: 'pre',
          fontFamily: `"${type.family}"`,
          fontSize: type.labels.px,
          fontWeight: type.labels.weight,
          lineHeight: type.labels.lineHeight,
          letterSpacing: look.letterSpacing,
          color: colour.paper,
          textShadow: textShadow(look.shadows, style),
        }}
      >
        {lines.join('\n')}
      </div>
    </div>
  )
}

/** The line from a label to what it names, ending in a dot. */
function Leader({ box, subject, style, look, arrival }: Omit<LabelProps, 'frame'> & { arrival: number }) {
  const { colour, format, scale } = style
  const { from, to } = leaderEnds(box, subject, look.gapPx * scale)
  return (
    <svg
      width={format.width}
      height={format.height}
      style={{ position: 'absolute', filter: `drop-shadow(0 0 ${look.lineShadowPx * scale}px ${colour.ink})` }}
    >
      <line
        x1={from.x}
        y1={from.y}
        x2={from.x + (to.x - from.x) * arrival}
        y2={from.y + (to.y - from.y) * arrival}
        stroke={colour.stress}
        strokeWidth={look.linePx * scale}
        strokeLinecap="round"
      />
      <circle cx={to.x} cy={to.y} r={look.dotPx * scale * arrival} fill={colour.stress} />
    </svg>
  )
}

/** From the label's near edge to the nearest point of what it names. */
function leaderEnds(box: LabelBox, [left, top, right, bottom]: Edges, gap: number) {
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const nearestX = Math.max(left, Math.min(x, right))
  const nearestY = Math.max(top, Math.min(y, bottom))
  switch (box.label.side) {
    case 'left':
      return { from: { x: box.left + box.width + gap, y }, to: { x: left, y: nearestY } }
    case 'right':
      return { from: { x: box.left - gap, y }, to: { x: right, y: nearestY } }
    case 'above':
      return { from: { x, y: box.top + box.height + gap }, to: { x: nearestX, y: top } }
    case 'below':
      return { from: { x, y: box.top - gap }, to: { x: nearestX, y: bottom } }
  }
}
