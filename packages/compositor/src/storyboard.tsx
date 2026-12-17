import { AbsoluteFill, Img, staticFile } from 'remotion'
import { Labels } from './labels'
import type { ProductionProps } from './production-video'
import { STORYBOARD_PANELS, storyboardFrames } from './storyboard-frames'
import { useTypeface } from './use-typeface'

const PANEL = { width: 432, height: 768, gap: 28, words: 130 }

export function storyboardSize(shots: number): { width: number; height: number } {
  return {
    width: STORYBOARD_PANELS * (PANEL.width + PANEL.gap) + PANEL.gap,
    height: shots * (PANEL.height + PANEL.words + PANEL.gap) + PANEL.gap,
  }
}

/** One row a shot: plain shapes, the real camera, the real labels, and the words being spoken. */
export function Storyboard({ cut, surveys, profile, plates }: ProductionProps) {
  useTypeface(profile.type)
  const { frame, colour, type } = profile
  const { safeArea } = frame
  return (
    <AbsoluteFill style={{ backgroundColor: colour.paper, fontFamily: `"${type.family}"`, color: colour.ink }}>
      {cut.shots.map((shot, row) => (
        <div key={shot.scene.id} style={{ position: 'absolute', left: PANEL.gap, top: PANEL.gap + row * (PANEL.height + PANEL.words + PANEL.gap) }}>
          {storyboardFrames(shot).map((at, column) => {
            const survey = surveys[row]
            return (
              <div key={at} style={{ position: 'absolute', left: column * (PANEL.width + PANEL.gap), width: PANEL.width, height: PANEL.height, overflow: 'hidden', borderRadius: 10 }}>
                <div style={{ width: frame.width, height: frame.height, transform: `scale(${PANEL.width / frame.width})`, transformOrigin: '0 0', position: 'relative' }}>
                  <Img src={staticFile(`${plates[shot.scene.id] ?? ''}/${String(at).padStart(4, '0')}.png`)} style={{ width: '100%', height: '100%' }} />
                  <div style={{ position: 'absolute', ...safeArea, border: `3px dashed ${colour.paper}`, opacity: 0.45 }} />
                  {survey && <Labels shot={shot} survey={survey} profile={profile} frame={at} />}
                </div>
              </div>
            )
          })}
          <div style={{ position: 'absolute', top: PANEL.height + 16, width: STORYBOARD_PANELS * (PANEL.width + PANEL.gap) - PANEL.gap, fontSize: 34, lineHeight: 1.25 }}>
            <b>
              {row + 1}. {shot.scene.id}
            </b>{' '}
            <span style={{ opacity: 0.65 }}>{(shot.scene.durationInFrames / cut.fps).toFixed(1)} s</span>
            <div>“{shot.speech.text}”</div>
          </div>
        </div>
      ))}
    </AbsoluteFill>
  )
}
