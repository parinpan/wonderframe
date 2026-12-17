import { layOutLabels, type CutShot, type LabelBox, type Profile, type Survey } from '@wonderframe/core/production'
import { useMemo } from 'react'
import { Easing, interpolate } from 'remotion'

const ENTER_FRAMES = 9
const LEAVE_FRAMES = 7
const LEADER_GAP = 12
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** Words beside a thing, tied to it by a thin line that follows it. */
export function Labels({ shot, survey, profile, frame }: { shot: CutShot; survey: Survey; profile: Profile; frame: number }) {
  const boxes = useMemo(() => layOutLabels(shot, survey, profile), [shot, survey, profile])
  return boxes.map((box) => <Label key={box.label.startFrame} box={box} survey={survey} profile={profile} frame={frame} />)
}

function Label({ box, survey, profile, frame }: { box: LabelBox; survey: Survey; profile: Profile; frame: number }) {
  const { label, lines, left, top, width, height } = box
  if (frame < label.startFrame || frame >= label.endFrame) return null
  const anchor = survey.anchors[label.target]?.[frame]
  if (!anchor) return null
  const arrival = interpolate(frame, [label.startFrame, label.startFrame + ENTER_FRAMES], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) })
  const leaving = interpolate(frame, [label.endFrame - LEAVE_FRAMES, label.endFrame], [1, 0], CLAMP)
  const { from, to } = leader(box, anchor)
  const { type, colour, frame: format } = profile
  const alignment = { left: 'right', right: 'left', above: 'center', below: 'center' } as const
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: arrival * leaving }}>
      <svg width={format.width} height={format.height} style={{ position: 'absolute', filter: `drop-shadow(0 0 5px ${colour.ink})` }}>
        <line x1={from.x} y1={from.y} x2={from.x + (to.x - from.x) * arrival} y2={from.y + (to.y - from.y) * arrival} stroke={colour.stress} strokeWidth={4} strokeLinecap="round" />
        <circle cx={to.x} cy={to.y} r={8 * arrival} fill={colour.stress} />
      </svg>
      <div
        style={{
          position: 'absolute',
          left,
          top,
          width,
          height,
          textAlign: alignment[label.side],
          whiteSpace: 'nowrap',
          fontFamily: `"${type.family}"`,
          fontSize: type.labelPx,
          fontWeight: type.labelWeight,
          lineHeight: 1.15,
          letterSpacing: '-0.01em',
          color: colour.paper,
          textShadow: `0 0 18px ${colour.ink}, 0 1px 4px ${colour.ink}`,
        }}
      >
        {lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </div>
  )
}

/** From the label's near edge to the nearest point of what it names. */
function leader({ label, left, top, width, height }: LabelBox, [l, t, r, b]: readonly [number, number, number, number]) {
  const middle = { x: left + width / 2, y: top + height / 2 }
  const within = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high))
  switch (label.side) {
    case 'left':
      return { from: { x: left + width + LEADER_GAP, y: middle.y }, to: { x: l, y: within(middle.y, t, b) } }
    case 'right':
      return { from: { x: left - LEADER_GAP, y: middle.y }, to: { x: r, y: within(middle.y, t, b) } }
    case 'above':
      return { from: { x: middle.x, y: top + height + LEADER_GAP }, to: { x: within(middle.x, l, r), y: t } }
    case 'below':
      return { from: { x: middle.x, y: top - LEADER_GAP }, to: { x: within(middle.x, l, r), y: b } }
  }
}
