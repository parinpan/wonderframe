import { Audio } from '@remotion/media'
import { type Cut, type CutShot, plateName, type Style, type Survey } from '@wonderframe/core'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion'
import type { Skin } from './skin'
import { useTypeface } from './use-typeface'

/** Everything a film needs, as plain data, so a render can be repeated from its props file. */
export interface FilmProps {
  readonly cut: Cut
  readonly surveys: readonly Survey[]
  readonly style: Style
  /** Plate folders by shot, relative to the served folder. */
  readonly plates: Readonly<Record<string, string>>
}

export interface SkinnedFilmProps extends FilmProps {
  readonly skin: Skin
}

/** Plates, then film stock, then words. Words stay above the grain so they are always crisp. */
export function FilmVideo({ cut, surveys, style, plates, skin }: SkinnedFilmProps) {
  useTypeface(style.type)
  return (
    <AbsoluteFill style={{ backgroundColor: style.colour.ink }}>
      {cut.shots.map(({ scene, startFrame }) => (
        <Sequence key={scene.id} name={scene.id} from={startFrame} durationInFrames={scene.durationInFrames}>
          <Plate folder={plates[scene.id] ?? ''} />
        </Sequence>
      ))}
      <skin.Finish style={style} />
      {cut.shots.map((shot, index) => (
        <Sequence
          key={shot.scene.id}
          name={`${shot.scene.id} words`}
          from={shot.startFrame}
          durationInFrames={shot.scene.durationInFrames}
        >
          <Words shot={shot} survey={surveys[index]} style={style} skin={skin} />
          <Voice shot={shot} volume={style.speech.volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}

function Plate({ folder }: { folder: string }) {
  const frame = useCurrentFrame()
  return <Img src={staticFile(`${folder}/${plateName(frame)}`)} style={{ width: '100%', height: '100%' }} />
}

interface WordsProps {
  readonly shot: CutShot
  readonly survey: Survey | undefined
  readonly style: Style
  readonly skin: Skin
}

function Words({ shot, survey, style, skin }: WordsProps) {
  const frame = useCurrentFrame()
  return (
    <>
      {survey && <skin.Labels shot={shot} survey={survey} style={style} frame={frame} />}
      <skin.Captions shot={shot} style={style} />
    </>
  )
}

function Voice({ shot: { speech, speechFrame }, volume }: { shot: CutShot; volume: number }) {
  if (!speech?.audioFile) return null
  return (
    <Sequence name="narration" from={speechFrame} layout="none">
      <Audio src={staticFile(speech.audioFile)} volume={volume} />
    </Sequence>
  )
}
