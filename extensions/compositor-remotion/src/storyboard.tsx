import { type CutShot, type Format, plateName, type Style, type Survey } from '@wonderframe/core'
import { AbsoluteFill, Img, staticFile } from 'remotion'
import type { SkinnedFilmProps } from './film-video'
import type { Skin } from './skin'
import { boardFrames, STORYBOARD_PANELS } from './storyboard-frames'
import { useTypeface } from './use-typeface'

const PANEL_WIDTH = 432
const GAP = 28
const WORDS_HEIGHT = 130
const COLUMN = PANEL_WIDTH + GAP

export function storyboardSize(shots: number, format: Format): { width: number; height: number } {
  return { width: STORYBOARD_PANELS * COLUMN + GAP, height: shots * rowHeight(format) + GAP }
}

/** One row a shot: plain shapes, the real camera, the real labels, and the words being spoken. */
export function Storyboard({ cut, surveys, style, plates, skin }: SkinnedFilmProps) {
  useTypeface(style.type)
  const { colour, type, format } = style
  return (
    <AbsoluteFill style={{ backgroundColor: colour.paper, fontFamily: `"${type.family}"`, color: colour.ink }}>
      {cut.shots.map((shot, row) => (
        <div key={shot.scene.id} style={{ position: 'absolute', left: GAP, top: GAP + row * rowHeight(format) }}>
          {boardFrames(shot.scene.durationInFrames).map((frame, column) => (
            <div key={frame} style={{ position: 'absolute', left: column * COLUMN }}>
              <Panel
                shot={shot}
                survey={surveys[row]}
                style={style}
                skin={skin}
                folder={plates[shot.scene.id] ?? ''}
                frame={frame}
              />
            </div>
          ))}
          <Script shot={shot} number={row + 1} top={panelHeight(format)} />
        </div>
      ))}
    </AbsoluteFill>
  )
}

function panelHeight({ width, height }: Format): number {
  return Math.round((PANEL_WIDTH * height) / width)
}

function rowHeight(format: Format): number {
  return panelHeight(format) + WORDS_HEIGHT + GAP
}

interface PanelProps {
  readonly shot: CutShot
  readonly survey: Survey | undefined
  readonly style: Style
  readonly skin: Skin
  readonly folder: string
  readonly frame: number
}

function Panel({ shot, survey, style, skin, folder, frame }: PanelProps) {
  const { width, height, safeArea } = style.format
  return (
    <div style={{ width: PANEL_WIDTH, height: panelHeight(style.format), overflow: 'hidden', borderRadius: 10 }}>
      <div
        style={{
          width,
          height,
          position: 'relative',
          transform: `scale(${PANEL_WIDTH / width})`,
          transformOrigin: '0 0',
        }}
      >
        <Img src={staticFile(`${folder}/${plateName(frame)}`)} style={{ width: '100%', height: '100%' }} />
        <div style={{ position: 'absolute', ...safeArea, border: `3px dashed ${style.colour.paper}`, opacity: 0.45 }} />
        {survey && <skin.Labels shot={shot} survey={survey} style={style} frame={frame} />}
      </div>
    </div>
  )
}

function Script({ shot: { scene, speech }, number, top }: { shot: CutShot; number: number; top: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: top + 16,
        width: STORYBOARD_PANELS * COLUMN - GAP,
        fontSize: 34,
        lineHeight: 1.25,
      }}
    >
      <b>
        {number}. {scene.id}
      </b>{' '}
      <span style={{ opacity: 0.65 }}>{(scene.durationInFrames / scene.fps).toFixed(1)} s</span>
      <div>{speech ? `“${speech.text}”` : 'No words'}</div>
    </div>
  )
}
