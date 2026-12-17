import type { FilmStyle, Standing } from '@wonderframe/core'
import type { CSSProperties } from 'react'
import { AbsoluteFill, useCurrentFrame } from 'remotion'
import type { ServedShot } from './served'

const SAYS: Readonly<Record<Exclude<Standing, 'right'>, string>> = {
  nearby: 'not drawn yet: nearest picture',
  old: 'out of date',
  none: 'no picture yet',
  guess: 'moves with something not measured yet',
}
/** As a share of the film's width, so that marks can be read in a small window. */
const TEXT = 1 / 24
const PROBLEMS_SHOWN = 5

interface MarksProps {
  readonly shots: readonly ServedShot[]
  readonly style: FilmStyle
  readonly problems: readonly string[]
}

/** What a preview must admit: pictures that are not what the film would show, and what is wrong with it. */
export function Marks({ shots, style, problems }: MarksProps) {
  const frame = useCurrentFrame()
  const shot = shots.find(({ startFrame, durationInFrames }) => {
    const within = frame - startFrame
    return within >= 0 && within < durationInFrames
  })
  const { colour, format } = style
  const tag: CSSProperties = {
    background: colour.ink,
    color: colour.paper,
    border: `2px solid ${colour.paper}`,
    padding: '0.3em 0.6em',
  }
  return (
    <AbsoluteFill style={{ fontFamily: 'system-ui', fontSize: format.width * TEXT, lineHeight: 1.3 }}>
      {shot?.layers.map(({ name, area, standing }) => {
        const state = standing?.[frame - shot.startFrame]
        if (!state || state === 'right') return null
        return (
          <div key={name} style={{ position: 'absolute', ...area }}>
            <span style={{ ...tag, position: 'absolute', top: 0, left: 0, whiteSpace: 'nowrap' }}>
              {name}: {SAYS[state]}
            </span>
          </div>
        )
      })}
      {problems.length > 0 && (
        <div
          style={{
            ...tag,
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            overflowWrap: 'anywhere',
            whiteSpace: 'pre-wrap',
          }}
        >
          {problems.slice(0, PROBLEMS_SHOWN).map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
          {problems.length > PROBLEMS_SHOWN && <div>and {problems.length - PROBLEMS_SHOWN} more</div>}
        </div>
      )}
    </AbsoluteFill>
  )
}
