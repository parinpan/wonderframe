import { SceneSpeech } from '@wonderframe/core'
import { type CutShot, captionArea, type Profile } from '@wonderframe/core/production'
import { useMemo } from 'react'
import { Easing, interpolate, useCurrentFrame } from 'remotion'

const LINGER_SECONDS = 0.45
const ENTER_SECONDS = 0.22
const LEAVE_SECONDS = 0.18
const RISE_PX = 14
const UNSPOKEN_OPACITY = 0.5
const SHADE_OPACITY = 0.62
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** The phrase arrives whole, then each word lights as it is spoken. */
export function Captions({ shot, profile }: { shot: CutShot; profile: Profile }) {
  const frame = useCurrentFrame()
  const speech = useMemo(() => new SceneSpeech(shot.speech), [shot.speech])
  const seconds = (frame - shot.speechFrame) / shot.scene.fps
  const half = ENTER_SECONDS / 2
  const phrase = speech.captionPhrases().findLast(({ startSeconds }) => startSeconds - half <= seconds)
  if (!phrase || seconds > phrase.endSeconds + LINGER_SECONDS) return null

  const { type, colour } = profile
  const area = captionArea(profile)
  const gone = phrase.endSeconds + LINGER_SECONDS
  const entrance = [phrase.startSeconds - half, phrase.startSeconds + half]
  const arrival = interpolate(seconds, entrance, [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) })
  const presence = arrival * interpolate(seconds, [gone - LEAVE_SECONDS, gone], [1, 0], CLAMP)
  const words = speech
    .words()
    .filter(({ startSeconds }) => startSeconds >= phrase.startSeconds && startSeconds < phrase.endSeconds)

  return (
    <>
      <Shade profile={profile} opacity={presence * SHADE_OPACITY} />
      <div
        style={{
          position: 'absolute',
          left: area.left,
          top: area.top,
          width: area.width,
          textAlign: 'center',
          textWrap: 'balance',
          fontFamily: `"${type.family}"`,
          fontSize: type.captionPx,
          fontWeight: type.captionWeight,
          lineHeight: type.captionLineHeight,
          letterSpacing: '-0.022em',
          color: colour.paper,
          opacity: presence,
          transform: `translateY(${(1 - arrival) * RISE_PX}px)`,
          textShadow: `0 2px 22px ${colour.ink}cc, 0 1px 3px ${colour.ink}`,
        }}
      >
        {words.map(({ text, startSeconds }, index) => {
          const spoken = interpolate(seconds, [startSeconds - 0.06, startSeconds + 0.08], [0, 1], CLAMP)
          const isLast = index === words.length - 1
          return (
            <span key={startSeconds} style={{ opacity: UNSPOKEN_OPACITY + (1 - UNSPOKEN_OPACITY) * spoken }}>
              {isLast ? withoutHangingPause(text) : text}{' '}
            </span>
          )
        })}
      </div>
    </>
  )
}

/** A soft shade behind the words, so they stay readable over bright metal or snow. */
function Shade({ profile, opacity }: { profile: Profile; opacity: number }) {
  const { top, height } = captionArea(profile)
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: top - height * 0.75,
        width: profile.frame.width,
        height: height * 2.5,
        opacity,
        background: `radial-gradient(ellipse 50% 50% at 50% 50%, ${profile.colour.ink} 25%, transparent)`,
      }}
    />
  )
}

/** A phrase shown alone should not end on a comma or colon. */
function withoutHangingPause(text: string): string {
  return text.replace(/[,:;]$/, '')
}
