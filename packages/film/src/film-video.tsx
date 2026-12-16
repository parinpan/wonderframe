import '@fontsource-variable/bricolage-grotesque'
import { Audio } from '@remotion/media'
import type { NarrationTrack } from '@wonderframe/core'
import { finish, narrationVolume, palette, typography, verticalFrame, verticalType } from '@wonderframe/style'
import { useEffect, useMemo, useState } from 'react'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame, useDelayRender } from 'remotion'
import { FilmCut, type FilmDefinition, type PlateQuality, type ShotNote } from './film-cut'
import { SpokenCaption } from './spoken-caption'

function useTypeface(): void {
  const { delayRender, continueRender, cancelRender } = useDelayRender()
  const [handle] = useState(() => delayRender('Loading the typeface'))
  useEffect(() => {
    document.fonts
      .load(`${verticalType.captionWeight} ${verticalType.captionPx}px "${typography.family}"`)
      .then(() => continueRender(handle), cancelRender)
  }, [handle, continueRender, cancelRender])
}

function Plate({ folder }: { folder: string }) {
  const frame = useCurrentFrame()
  return <Img src={staticFile(`${folder}/${FilmCut.plateName(frame)}`)} style={{ width: '100%', height: '100%' }} />
}

/** Grain and vignette sit over every plate, so separately rendered shots share one film stock. */
function Finish({ frame }: { frame: number }) {
  return (
    <>
      <AbsoluteFill
        style={{ background: `radial-gradient(ellipse 78% 70% at 50% 48%, transparent 55%, ${palette.ink})`, opacity: finish.vignette }}
      />
      <AbsoluteFill style={{ mixBlendMode: 'overlay', opacity: finish.grain * 4 }}>
        <svg width="100%" height="100%">
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" seed={frame} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
    </>
  )
}

/** Notes sit just under the tallest caption. */
const CAPTION_LINES = 2

function Note({ text, edge }: ShotNote) {
  const { safeArea } = verticalFrame
  const captionHeight = verticalType.captionPx * verticalType.captionLineHeight * CAPTION_LINES
  const offset = edge === 'bottom' ? safeArea.height - verticalType.notePx * 1.5 : captionHeight + verticalType.notePx
  return (
    <div
      style={{
        position: 'absolute',
        left: safeArea.left,
        width: safeArea.width,
        top: safeArea.top + offset,
        textAlign: 'right',
        whiteSpace: 'pre-line',
        lineHeight: 1.25,
        fontFamily: `"${typography.family}"`,
        fontSize: verticalType.notePx,
        fontWeight: 520,
        color: palette.chalk,
        textShadow: `0 1px 10px ${palette.ink}, 0 0 3px ${palette.ink}`,
      }}
    >
      {text}
    </div>
  )
}

/** Plays a cut: Blender's plates, the narrator, captions, and the shared finish. */
export function FilmVideo({ film, track, quality }: { film: FilmDefinition; track: NarrationTrack; quality: PlateQuality }) {
  useTypeface()
  const frame = useCurrentFrame()
  const cut = useMemo(() => new FilmCut(film, track), [film, track])
  const emphasis = useMemo(() => film.shots.flatMap((shot) => shot.emphasis ?? []), [film])
  const voice = cut.voices.findLast(({ startFrame }) => startFrame - verticalFrame.fps / 2 <= frame)
  return (
    <AbsoluteFill style={{ backgroundColor: palette.ink }}>
      {cut.shots.map((shot) => (
        <Sequence key={shot.id} name={shot.id} from={shot.startFrame} durationInFrames={shot.durationInFrames}>
          <Plate folder={cut.plateFolder(shot.id, quality)} />
        </Sequence>
      ))}
      <Finish frame={frame} />
      {cut.shots.map(
        (shot) =>
          shot.note && (
            <Sequence key={shot.id} name={`${shot.id} note`} from={shot.startFrame} durationInFrames={shot.durationInFrames} layout="none">
              <Note {...shot.note} />
            </Sequence>
          ),
      )}
      {voice && <SpokenCaption voice={voice} frame={frame} emphasis={emphasis} />}
      {cut.voices.map(
        ({ speech, startFrame }) =>
          speech.audioFile && (
            <Sequence key={startFrame} name="narration" from={startFrame} layout="none">
              <Audio src={staticFile(`${film.episodeId}/${speech.audioFile}`)} volume={narrationVolume} />
            </Sequence>
          ),
      )}
    </AbsoluteFill>
  )
}
