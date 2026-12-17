import { SceneSpeech } from '@wonderframe/core'
import type { CutShot, Profile } from '@wonderframe/core/production'
import { useMemo } from 'react'
import { Easing, interpolate, useCurrentFrame } from 'remotion'

const LINGER_SECONDS = 0.45
const ENTER_SECONDS = 0.22
const LEAVE_SECONDS = 0.18
const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** The phrase arrives whole, then each word lights as it is spoken. */
export function Captions({ shot, profile }: { shot: CutShot; profile: Profile }) {
  const frame = useCurrentFrame()
  const speech = useMemo(() => new SceneSpeech(shot.speech), [shot.speech])
  const seconds = (frame - shot.speechFrame) / shot.scene.fps
  const phrase = speech.captionPhrases().findLast(({ startSeconds }) => startSeconds - ENTER_SECONDS / 2 <= seconds)
  if (!phrase || seconds > phrase.endSeconds + LINGER_SECONDS) return null
  const words = speech.words().filter(({ startSeconds }) => startSeconds >= phrase.startSeconds && startSeconds < phrase.endSeconds)
  const arrival = interpolate(seconds, [phrase.startSeconds - ENTER_SECONDS / 2, phrase.startSeconds + ENTER_SECONDS / 2], [0, 1], {
    ...CLAMP,
    easing: Easing.out(Easing.cubic),
  })
  const gone = phrase.endSeconds + LINGER_SECONDS
  const { type, colour, frame: format } = profile
  const presence = arrival * interpolate(seconds, [gone - LEAVE_SECONDS, gone], [1, 0], CLAMP)
  const height = type.captionPx * type.captionLineHeight * type.captionLines
  return (
    <>
      {/* A soft shade, so words stay readable over bright metal or snow. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: format.safeArea.top - height * 0.75,
          width: format.width,
          height: height * 2.5,
          opacity: presence * 0.62,
          background: `radial-gradient(ellipse 50% 50% at 50% 50%, ${colour.ink} 25%, transparent)`,
        }}
      />
    <div
      style={{
        position: 'absolute',
        left: format.safeArea.left,
        top: format.safeArea.top,
        width: format.safeArea.width,
        textAlign: 'center',
        textWrap: 'balance',
        fontFamily: `"${type.family}"`,
        fontSize: type.captionPx,
        fontWeight: type.captionWeight,
        lineHeight: type.captionLineHeight,
        letterSpacing: '-0.022em',
        color: colour.paper,
        opacity: presence,
        transform: `translateY(${(1 - arrival) * 14}px)`,
        textShadow: `0 2px 22px ${colour.ink}cc, 0 1px 3px ${colour.ink}`,
      }}
    >
      {words.map((word, index) => {
        // A phrase shown alone should not end on a hanging comma or colon.
        const text = index === words.length - 1 ? word.text.replace(/[,:;]$/, '') : word.text
        const spoken = interpolate(seconds, [word.startSeconds - 0.06, word.startSeconds + 0.08], [0, 1], CLAMP)
        return (
          <span key={word.startSeconds} style={{ opacity: 0.5 + 0.5 * spoken }}>
            {text}{' '}
          </span>
        )
      })}
    </div>
    </>
  )
}
