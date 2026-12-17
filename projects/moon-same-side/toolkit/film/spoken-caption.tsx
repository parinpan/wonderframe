import { palette, typography, verticalFrame, verticalType } from '#style'
import { Easing, interpolate } from 'remotion'
import type { PlacedVoice } from './film-cut'

const PHRASE_LENGTH = { longest: 48, shortest: 14 }
const LINGER_SECONDS = 0.45
const ENTER_SECONDS = 0.22
const LEAVE_SECONDS = 0.18

/** Captions in the safe area: the phrase arrives whole, then each word lights as it is spoken. */
export function SpokenCaption({
  voice,
  frame,
  emphasis,
}: {
  voice: PlacedVoice
  frame: number
  emphasis: readonly string[]
}) {
  const seconds = (frame - voice.startFrame) / verticalFrame.fps
  const phrase = voice.speech.captionPhrases(PHRASE_LENGTH).findLast(({ startSeconds }) => startSeconds - ENTER_SECONDS / 2 <= seconds)
  if (!phrase || seconds > phrase.endSeconds + LINGER_SECONDS) return null
  const words = voice.speech
    .words()
    .filter(({ startSeconds }) => startSeconds >= phrase.startSeconds && startSeconds < phrase.endSeconds)
  const arrival = interpolate(seconds, [phrase.startSeconds - ENTER_SECONDS / 2, phrase.startSeconds + ENTER_SECONDS / 2], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  })
  const gone = phrase.endSeconds + LINGER_SECONDS
  const departure = interpolate(seconds, [gone - LEAVE_SECONDS, gone], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const { safeArea } = verticalFrame
  return (
    <div
      style={{
        position: 'absolute',
        left: safeArea.left,
        top: safeArea.top,
        width: safeArea.width,
        textAlign: 'center',
        textWrap: 'balance',
        fontFamily: `"${typography.family}"`,
        fontSize: verticalType.captionPx,
        fontWeight: verticalType.captionWeight,
        lineHeight: verticalType.captionLineHeight,
        letterSpacing: '-0.022em',
        color: palette.chalk,
        opacity: arrival * departure,
        transform: `translateY(${(1 - arrival) * 14}px)`,
        textShadow: `0 2px 22px ${palette.ink}cc, 0 1px 3px ${palette.ink}`,
      }}
    >
      {words.map((word, index) => {
        // A phrase shown alone should not end on a hanging comma or colon.
        const text = index === words.length - 1 ? word.text.replace(/[,:;]$/, '') : word.text
        const spoken = interpolate(seconds, [word.startSeconds - 0.06, word.startSeconds + 0.08], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
        const stressed = emphasis.includes(word.text.replace(/[^\p{L}\p{N}-]/gu, ''))
        return (
          <span key={word.startSeconds} style={{ opacity: 0.5 + 0.5 * spoken, color: stressed && spoken > 0 ? palette.brass : undefined }}>
            {text}{' '}
          </span>
        )
      })}
    </div>
  )
}
