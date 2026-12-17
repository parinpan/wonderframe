import { type Edges, type LabelBox, layOutLabels, type Style } from '@wonderframe/core'
import { useMemo } from 'react'
import { Easing, interpolate } from 'remotion'
import type { LabelsProps } from '../skin'

const ENTER_FRAMES = 9
const LEAVE_FRAMES = 7
const LEADER_GAP_PX = 12
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const TEXT_ALIGN = { left: 'right', right: 'left', above: 'center', below: 'center' } as const

/** Sizes are for the reference picture. */
export interface LeaderLook {
  readonly linePx: number
  readonly dotPx: number
  readonly letterSpacing: string
}

interface LabelProps {
  readonly box: LabelBox
  readonly anchor: Edges
  readonly style: Style
  readonly look: LeaderLook
  readonly frame: number
}

/** Words beside a thing, tied to it by a thin line that follows it. */
export function LeaderLabels({ shot, survey, style, frame, look }: LabelsProps & { look: LeaderLook }) {
  const boxes = useMemo(() => layOutLabels(shot, survey, style), [shot, survey, style])
  return boxes.map((box) => {
    const { target, text, startFrame, endFrame } = box.label
    const anchor = survey.anchors[target]?.[frame]
    const isShowing = frame >= startFrame && frame < endFrame
    if (!(isShowing && anchor)) return null
    const key = `${target} ${text} ${startFrame}`
    return <Label key={key} box={box} anchor={anchor} style={style} look={look} frame={frame} />
  })
}

function Label({ box, anchor, style, look, frame }: LabelProps) {
  const { label, lines, left, top, width, height } = box
  const { startFrame, endFrame, side } = label
  const { type, colour } = style
  const arrival = interpolate(frame, [startFrame, startFrame + ENTER_FRAMES], [0, 1], {
    ...CLAMP,
    easing: Easing.out(Easing.cubic),
  })
  const leaving = interpolate(frame, [endFrame - LEAVE_FRAMES, endFrame], [1, 0], CLAMP)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: arrival * leaving }}>
      <Leader box={box} anchor={anchor} style={style} look={look} arrival={arrival} />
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
          textShadow: `0 0 18px ${colour.ink}, 0 1px 4px ${colour.ink}`,
        }}
      >
        {lines.join('\n')}
      </div>
    </div>
  )
}

/** The line from a label to what it names, ending in a dot. */
function Leader({ box, anchor, style, look, arrival }: Omit<LabelProps, 'frame'> & { arrival: number }) {
  const { colour, format, scale } = style
  const { from, to } = leaderEnds(box, anchor, LEADER_GAP_PX * scale)
  return (
    <svg
      width={format.width}
      height={format.height}
      style={{ position: 'absolute', filter: `drop-shadow(0 0 5px ${colour.ink})` }}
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
