import { captionArea, SceneSpeech, type SceneSpeechData, type Style } from '@wonderframe/core'
import { useMemo } from 'react'
import { Easing, interpolate, useCurrentFrame } from 'remotion'
import type { CaptionsProps } from '../skin'

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

export interface CaptionLook {
  readonly enterSeconds: number
  readonly lingerSeconds: number
  readonly leaveSeconds: number
  /** How far a phrase rises as it arrives, for the reference picture. */
  readonly risePx: number
  /** Of words not yet said. */
  readonly waitingOpacity: number
  /** Of the dark patch that keeps words readable over bright pictures. */
  readonly shadeOpacity: number
  readonly letterSpacing: string
}

/** A phrase arrives whole, then each word lights as it is spoken. */
export function SpokenCaptions({ shot, style, look }: CaptionsProps & { look: CaptionLook }) {
  if (!shot.speech) return null
  return <Phrase shot={shot} style={style} look={look} data={shot.speech} />
}

function Phrase({ shot, style, look, data }: CaptionsProps & { look: CaptionLook; data: SceneSpeechData }) {
  const frame = useCurrentFrame()
  const speech = useMemo(() => new SceneSpeech(data), [data])
  const { captions, family } = style.type
  const { longestPhrase: longest, shortestPhrase: shortest } = captions
  const seconds = (frame - shot.speechFrame) / shot.scene.fps
  const half = look.enterSeconds / 2
  const phrase = speech
    .captionPhrases({ longest, shortest })
    .findLast(({ startSeconds }) => startSeconds - half <= seconds)
  if (!phrase || seconds > phrase.endSeconds + look.lingerSeconds) return null

  const { colour } = style
  const area = captionArea(style)
  const gone = phrase.endSeconds + look.lingerSeconds
  const entrance = [phrase.startSeconds - half, phrase.startSeconds + half]
  const arrival = interpolate(seconds, entrance, [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) })
  const presence = arrival * interpolate(seconds, [gone - look.leaveSeconds, gone], [1, 0], CLAMP)
  const words = speech
    .words()
    .filter(({ startSeconds }) => startSeconds >= phrase.startSeconds && startSeconds < phrase.endSeconds)

  return (
    <>
      <Shade style={style} opacity={presence * look.shadeOpacity} />
      <div
        style={{
          position: 'absolute',
          left: area.left,
          top: area.top,
          width: area.width,
          textAlign: 'center',
          textWrap: 'balance',
          fontFamily: `"${family}"`,
          fontSize: captions.px,
          fontWeight: captions.weight,
          lineHeight: captions.lineHeight,
          letterSpacing: look.letterSpacing,
          color: colour.paper,
          opacity: presence,
          transform: `translateY(${(1 - arrival) * look.risePx * style.scale}px)`,
          textShadow: `0 2px 22px ${colour.ink}cc, 0 1px 3px ${colour.ink}`,
        }}
      >
        {words.map(({ text, startSeconds }, index) => {
          const spoken = interpolate(seconds, [startSeconds - 0.06, startSeconds + 0.08], [0, 1], CLAMP)
          const isLast = index === words.length - 1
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
function Shade({ style, opacity }: { style: Style; opacity: number }) {
  const { top, height } = captionArea(style)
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
