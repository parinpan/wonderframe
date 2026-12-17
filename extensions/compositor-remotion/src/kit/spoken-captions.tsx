import type { Rectangle, Style } from '@wonderframe/core'
import { Easing, interpolate } from 'remotion'
import type { CaptionsProps } from '../skin'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

export interface CaptionLook {
  readonly enterSeconds: number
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
  readonly shadeOpacity: number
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
  const arrival = interpolate(seconds, entrance, [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) })
  const presence = arrival * interpolate(seconds, [gone - look.leaveSeconds, gone], [1, 0], CLAMP)

  return (
    <>
      <Shade area={area} style={style} opacity={presence * look.shadeOpacity} />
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
          textShadow: `0 2px 22px ${colour.ink}cc, 0 1px 3px ${colour.ink}`,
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

/** A soft shade behind the words, so they stay readable over bright metal or snow. */
function Shade({ area: { top, height }, style, opacity }: { area: Rectangle; style: Style; opacity: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: top - height * 0.75,
        width: style.format.width,
        height: height * 2.5,
        opacity,
        background: `radial-gradient(ellipse 50% 50% at 50% 50%, ${style.colour.ink} 25%, transparent)`,
      }}
    />
  )
}

/** A phrase shown alone should not end on a comma or colon. */
function withoutHangingPause(text: string): string {
  return text.replace(/[,:;]$/, '')
}
