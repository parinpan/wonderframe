import type { FilmStyle, Rectangle } from '@wonderframe/core'
import { type EasingFunction, interpolate } from 'remotion'
import type { CaptionsProps } from '../skin'
import { type Shadow, textShadow } from './shadow'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

export interface CaptionLook {
  readonly enterSeconds: number
  /** How it arrives. It leaves at an even pace. */
  readonly easing: EasingFunction
  readonly lingerSeconds: number
  readonly leaveSeconds: number
  /** A word starts to light this long before it is said, and is fully lit this long after. */
  readonly lightsBeforeSeconds: number
  readonly litAfterSeconds: number
  /** How far a phrase rises as it arrives, for the reference picture. */
  readonly risePx: number
  /** Of words not yet said. */
  readonly waitingOpacity: number
  /** Of the dark patch that keeps words readable over bright pictures. */
  readonly shade: {
    readonly opacity: number
    /** Times as tall as the words. */
    readonly height: number
    /** How much of it is solid before it fades, in percent. */
    readonly solid: number
  }
  readonly shadows: readonly Shadow[]
  readonly letterSpacing: string
}

/** A phrase arrives whole, then each word lights as it is spoken. */
export function SpokenCaptions({ captions, style, frame, look }: CaptionsProps & { look: CaptionLook }) {
  const { area, phrases } = captions
  const seconds = frame / style.format.fps
  const half = look.enterSeconds / 2
  const phrase = phrases.findLast(({ startSeconds }) => startSeconds - half <= seconds)
  const gone = (phrase?.endSeconds ?? 0) + look.lingerSeconds
  if (!phrase || seconds > gone) return null

  const { colour, type } = style
  const entrance = [phrase.startSeconds - half, phrase.startSeconds + half]
  const arrival = interpolate(seconds, entrance, [0, 1], { ...CLAMP, easing: look.easing })
  const presence = arrival * interpolate(seconds, [gone - look.leaveSeconds, gone], [1, 0], CLAMP)

  return (
    <>
      <Shade area={area} style={style} look={look.shade} presence={presence} />
      <div
        style={{
          position: 'absolute',
          left: area.left,
          top: area.top,
          width: area.width,
          textAlign: 'center',
          textWrap: 'balance',
          fontFamily: `"${type.family}"`,
          fontSize: type.captions.px,
          fontWeight: type.captions.weight,
          lineHeight: type.captions.lineHeight,
          letterSpacing: look.letterSpacing,
          color: colour.paper,
          opacity: presence,
          transform: `translateY(${(1 - arrival) * look.risePx * style.scale}px)`,
          textShadow: textShadow(look.shadows, style),
        }}
      >
        {phrase.words.map(({ text, startSeconds }, index) => {
          const lighting = [startSeconds - look.lightsBeforeSeconds, startSeconds + look.litAfterSeconds]
          const spoken = interpolate(seconds, lighting, [0, 1], CLAMP)
          const isLast = index === phrase.words.length - 1
          return (
            <span key={startSeconds} style={{ opacity: look.waitingOpacity + (1 - look.waitingOpacity) * spoken }}>
              {isLast ? withoutHangingPause(text) : text}{' '}
            </span>
          )
        })}
      </div>
    </>
  )
}

interface ShadeProps {
  readonly area: Rectangle
  readonly style: FilmStyle
  readonly look: CaptionLook['shade']
  readonly presence: number
}

/** A soft shade behind the words, so they stay readable over bright metal or snow. */
function Shade({ area, style, look, presence }: ShadeProps) {
  const height = area.height * look.height
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: area.top - (height - area.height) / 2,
        width: style.format.width,
        height,
        opacity: presence * look.opacity,
        background: `radial-gradient(ellipse 50% 50% at 50% 50%, ${style.colour.ink} ${look.solid}%, transparent)`,
      }}
    />
  )
}

/** A phrase shown alone should not end on a comma or colon. */
function withoutHangingPause(text: string): string {
  return text.replace(/[,:;]$/, '')
}
