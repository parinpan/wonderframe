import {
  type CutShot,
  type Edges,
  type LabelBox,
  layOutLabels,
  type Profile,
  type Survey,
} from '@wonderframe/core/production'
import { useMemo } from 'react'
import { Easing, interpolate } from 'remotion'

const ENTER_FRAMES = 9
const LEAVE_FRAMES = 7
const LEADER_GAP_PX = 12
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const TEXT_ALIGN = { left: 'right', right: 'left', above: 'center', below: 'center' } as const

interface LabelsProps {
  readonly shot: CutShot
  readonly survey: Survey
  readonly profile: Profile
  readonly frame: number
}

/** Words beside a thing, tied to it by a thin line that follows it. */
export function Labels({ shot, survey, profile, frame }: LabelsProps) {
  const boxes = useMemo(() => layOutLabels(shot, survey, profile), [shot, survey, profile])
  return boxes.map((box) => {
    const { target, text, startFrame, endFrame } = box.label
    const anchor = survey.anchors[target]?.[frame]
    const isShowing = frame >= startFrame && frame < endFrame
    if (!(isShowing && anchor)) return null
    return <Label key={`${target} ${text} ${startFrame}`} box={box} anchor={anchor} profile={profile} frame={frame} />
  })
}

function Label({ box, anchor, profile, frame }: { box: LabelBox; anchor: Edges; profile: Profile; frame: number }) {
  const { label, lines, left, top, width, height } = box
  const { startFrame, endFrame, side } = label
  const { type, colour } = profile
  const arrival = interpolate(frame, [startFrame, startFrame + ENTER_FRAMES], [0, 1], {
    ...CLAMP,
    easing: Easing.out(Easing.cubic),
  })
  const leaving = interpolate(frame, [endFrame - LEAVE_FRAMES, endFrame], [1, 0], CLAMP)
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: arrival * leaving }}>
      <Leader box={box} anchor={anchor} profile={profile} arrival={arrival} />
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
          fontSize: type.labelPx,
          fontWeight: type.labelWeight,
          lineHeight: type.labelLineHeight,
          letterSpacing: '-0.01em',
          color: colour.paper,
          textShadow: `0 0 18px ${colour.ink}, 0 1px 4px ${colour.ink}`,
        }}
      >
        {lines.join('\n')}
      </div>
    </div>
  )
}

interface LeaderProps {
  readonly box: LabelBox
  readonly anchor: Edges
  readonly profile: Profile
  readonly arrival: number
}

/** The line from a label to what it names, ending in a dot. */
function Leader({ box, anchor, profile, arrival }: LeaderProps) {
  const { colour, frame } = profile
  const { from, to } = leaderEnds(box, anchor)
  return (
    <svg
      width={frame.width}
      height={frame.height}
      style={{ position: 'absolute', filter: `drop-shadow(0 0 5px ${colour.ink})` }}
    >
      <line
        x1={from.x}
        y1={from.y}
        x2={from.x + (to.x - from.x) * arrival}
        y2={from.y + (to.y - from.y) * arrival}
        stroke={colour.stress}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <circle cx={to.x} cy={to.y} r={8 * arrival} fill={colour.stress} />
    </svg>
  )
}

/** From the label's near edge to the nearest point of what it names. */
function leaderEnds(box: LabelBox, [left, top, right, bottom]: Edges) {
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const nearestX = Math.max(left, Math.min(x, right))
  const nearestY = Math.max(top, Math.min(y, bottom))
  switch (box.label.side) {
    case 'left':
      return { from: { x: box.left + box.width + LEADER_GAP_PX, y }, to: { x: left, y: nearestY } }
    case 'right':
      return { from: { x: box.left - LEADER_GAP_PX, y }, to: { x: right, y: nearestY } }
    case 'above':
      return { from: { x, y: box.top + box.height + LEADER_GAP_PX }, to: { x: nearestX, y: top } }
    case 'below':
      return { from: { x, y: box.top - LEADER_GAP_PX }, to: { x: nearestX, y: bottom } }
  }
}
