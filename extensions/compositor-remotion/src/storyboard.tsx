import type { FilmStyle, Format } from '@wonderframe/core'
import { AbsoluteFill } from 'remotion'
import type { DressedFilmProps } from './film-video'
import { Layers } from './layers'
import type { Players } from './player'
import type { ServedShot } from './served'
import type { Skin } from './skin'
import { boardFrames, STORYBOARD_PANELS } from './storyboard-frames'
import { Titles } from './titles'
import { useTypeface } from './use-typeface'

const PANEL_WIDTH = 432
const GAP = 28
const WORDS_HEIGHT = 130
const COLUMN = PANEL_WIDTH + GAP

export function storyboardSize(shots: number, format: Format): { width: number; height: number } {
  return { width: STORYBOARD_PANELS * COLUMN + GAP, height: shots * rowHeight(format) + GAP }
}

/** One row a shot: plain shapes, the real camera, the real labels, and the words being spoken. */
export function Storyboard({ shots, style, skin, players }: DressedFilmProps) {
  useTypeface(style.type)
  const { colour, type, format } = style
  return (
    <AbsoluteFill style={{ backgroundColor: colour.paper, fontFamily: `"${type.family}"`, color: colour.ink }}>
      {shots.map((shot, row) => (
        <div key={shot.id} style={{ position: 'absolute', left: GAP, top: GAP + row * rowHeight(format) }}>
          {boardFrames(shot.durationInFrames).map((frame, column) => (
            <div key={frame} style={{ position: 'absolute', left: column * COLUMN }}>
              <Panel shot={shot} style={style} skin={skin} players={players} frame={frame} />
            </div>
          ))}
          <Script shot={shot} fps={format.fps} number={row + 1} top={panelHeight(format)} />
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
  readonly shot: ServedShot
  readonly style: FilmStyle
  readonly skin: Skin
  readonly players: Players
  readonly frame: number
}

function Panel({ shot: { layers, labels, titles }, style, skin, players, frame }: PanelProps) {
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
        <Layers layers={layers} frame={frame} style={style} players={players} />
        <div style={{ position: 'absolute', ...safeArea, border: `3px dashed ${style.colour.paper}`, opacity: 0.45 }} />
        <skin.Labels labels={labels} style={style} frame={frame} />
        <Titles titles={titles} style={style} frame={frame} skin={skin} />
      </div>
    </div>
  )
}

interface ScriptProps {
  readonly shot: ServedShot
  readonly fps: number
  readonly number: number
  readonly top: number
}

function Script({ shot: { id, durationInFrames, speech, titles }, fps, number, top }: ScriptProps) {
  const written = titles.map(({ title }) => title.text).join(' / ')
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
        {number}. {id}
      </b>{' '}
      <span style={{ opacity: 0.65 }}>{(durationInFrames / fps).toFixed(1)} s</span>
      <div>{speech ? `“${speech.text}”` : written || 'No words'}</div>
    </div>
  )
}
