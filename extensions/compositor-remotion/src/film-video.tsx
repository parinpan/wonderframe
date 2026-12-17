import { Audio } from '@remotion/media'
import { type Captions, type Cut, type LabelBox, plateName, type Speech, type Style } from '@wonderframe/core'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion'
import type { Skin } from './skin'
import { useTypeface } from './use-typeface'

/** Everything a film needs, as plain data, so a render can be repeated from its props file. */
export interface FilmProps {
  readonly cut: Cut
  /** By shot. */
  readonly labels: Readonly<Record<string, readonly LabelBox[]>>
  readonly style: Style
  /** Plate folders by shot, relative to the served folder. */
  readonly plates: Readonly<Record<string, string>>
}

export interface SkinnedFilmProps extends FilmProps {
  readonly skin: Skin
}

/** Plates, then film stock, then words. Words stay above the grain so they are always crisp. */
export function FilmVideo({ cut, labels, style, plates, skin }: SkinnedFilmProps) {
  useTypeface(style.type)
  return (
    <AbsoluteFill style={{ backgroundColor: style.colour.ink }}>
      {cut.shots.map(({ scene, startFrame }) => (
        <Sequence key={scene.id} name={scene.id} from={startFrame} durationInFrames={scene.durationInFrames}>
          <Plate folder={plates[scene.id] ?? ''} />
        </Sequence>
      ))}
      <skin.Finish style={style} />
      {cut.shots.map(({ scene, startFrame, captions, speech }) => (
        <Sequence key={scene.id} name={`${scene.id} words`} from={startFrame} durationInFrames={scene.durationInFrames}>
          <Words labels={labels[scene.id] ?? []} captions={captions} style={style} skin={skin} />
          <Voice speech={speech} volume={style.speech.volume} />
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
  readonly labels: readonly LabelBox[]
  readonly captions: Captions | null
  readonly style: Style
  readonly skin: Skin
}

function Words({ labels, captions, style, skin }: WordsProps) {
  const frame = useCurrentFrame()
  return (
    <>
      <skin.Labels labels={labels} style={style} frame={frame} />
      {captions && <skin.Captions captions={captions} style={style} frame={frame} />}
    </>
  )
}

function Voice({ speech, volume }: { speech: Speech | null; volume: number }) {
  if (!speech?.audioFile) return null
  return (
    <Sequence name="narration" from={speech.startFrame} layout="none">
      <Audio src={staticFile(speech.audioFile)} volume={volume} />
    </Sequence>
  )
}
