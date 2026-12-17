import { type CutShot, type Profile, plateName, type Survey } from '@wonderframe/core/production'
import { AbsoluteFill, Img, staticFile } from 'remotion'
import { Labels } from './labels'
import type { ProductionProps } from './production-video'
import { STORYBOARD_PANELS, storyboardFrames } from './storyboard-frames'
import { useTypeface } from './use-typeface'

const PANEL = { width: 432, height: 768 }
const GAP = 28
const WORDS_HEIGHT = 130
const COLUMN = PANEL.width + GAP
const ROW = PANEL.height + WORDS_HEIGHT + GAP

export function storyboardSize(shots: number): { width: number; height: number } {
  return { width: STORYBOARD_PANELS * COLUMN + GAP, height: shots * ROW + GAP }
}

/** One row a shot: plain shapes, the real camera, the real labels, and the words being spoken. */
export function Storyboard({ cut, surveys, profile, plates }: ProductionProps) {
  useTypeface(profile.type)
  const { colour, type } = profile
  return (
    <AbsoluteFill style={{ backgroundColor: colour.paper, fontFamily: `"${type.family}"`, color: colour.ink }}>
      {cut.shots.map((shot, row) => (
        <div key={shot.scene.id} style={{ position: 'absolute', left: GAP, top: GAP + row * ROW }}>
          {storyboardFrames(shot).map((frame, column) => (
            <div key={frame} style={{ position: 'absolute', left: column * COLUMN }}>
              <Panel
                shot={shot}
                survey={surveys[row]}
                profile={profile}
                folder={plates[shot.scene.id] ?? ''}
                frame={frame}
              />
            </div>
          ))}
          <Script shot={shot} number={row + 1} />
        </div>
      ))}
    </AbsoluteFill>
  )
}

interface PanelProps {
  readonly shot: CutShot
  readonly survey: Survey | undefined
  readonly profile: Profile
  readonly folder: string
  readonly frame: number
}

function Panel({ shot, survey, profile, folder, frame }: PanelProps) {
  const { width, height, safeArea } = profile.frame
  return (
    <div style={{ ...PANEL, overflow: 'hidden', borderRadius: 10 }}>
      <div
        style={{
          width,
          height,
          position: 'relative',
          transform: `scale(${PANEL.width / width})`,
          transformOrigin: '0 0',
        }}
      >
        <Img src={staticFile(`${folder}/${plateName(frame)}`)} style={{ width: '100%', height: '100%' }} />
        <div
          style={{ position: 'absolute', ...safeArea, border: `3px dashed ${profile.colour.paper}`, opacity: 0.45 }}
        />
        {survey && <Labels shot={shot} survey={survey} profile={profile} frame={frame} />}
      </div>
    </div>
  )
}

function Script({ shot: { scene, speech }, number }: { shot: CutShot; number: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: PANEL.height + 16,
        width: STORYBOARD_PANELS * COLUMN - GAP,
        fontSize: 34,
        lineHeight: 1.25,
      }}
    >
      <b>
        {number}. {scene.id}
      </b>{' '}
      <span style={{ opacity: 0.65 }}>{(scene.durationInFrames / scene.fps).toFixed(1)} s</span>
      <div>“{speech.text}”</div>
    </div>
  )
}
