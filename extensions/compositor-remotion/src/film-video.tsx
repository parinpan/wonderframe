import { Audio } from '@remotion/media'
import type { FilmIngredients, FilmStyle, Speech } from '@wonderframe/core'
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { Layers } from './layers'
import type { Players } from './player'
import type { ServedShot } from './served'
import type { Skin } from './skin'
import { Titles } from './titles'
import { useTypeface } from './use-typeface'

/** Everything a film needs, as plain data, so a render can be repeated from its props file. */
export interface FilmProps extends Pick<FilmIngredients, 'durationInFrames' | 'style'> {
  readonly shots: readonly ServedShot[]
}

export interface DressedFilmProps extends FilmProps {
  readonly skin: Skin
  readonly players: Players
}

/** Pictures, then film stock, then words. Words stay above the grain so they are always crisp. */
export function FilmVideo({ shots, style, skin, players }: DressedFilmProps) {
  useTypeface(style.type)
  return (
    <AbsoluteFill style={{ backgroundColor: style.colour.ink }}>
      {shots.map(({ id, startFrame, durationInFrames, layers }) => (
        <Sequence key={id} name={id} from={startFrame} durationInFrames={durationInFrames}>
          <Pictures layers={layers} style={style} players={players} />
        </Sequence>
      ))}
      <skin.Finish style={style} />
      {shots.map((shot) => {
        const { id, startFrame, durationInFrames, speech } = shot
        return (
          <Sequence key={id} name={`${id} words`} from={startFrame} durationInFrames={durationInFrames}>
            <Words shot={shot} style={style} skin={skin} />
            <Voice speech={speech} volume={style.speech.volume} />
          </Sequence>
        )
      })}
    </AbsoluteFill>
  )
}

interface PicturesProps extends Pick<ServedShot, 'layers'> {
  readonly style: FilmStyle
  readonly players: Players
}

function Pictures(props: PicturesProps) {
  return <Layers {...props} frame={useCurrentFrame()} />
}

interface WordsProps {
  readonly shot: ServedShot
  readonly style: FilmStyle
  readonly skin: Skin
}

function Words({ shot: { labels, titles, captions }, style, skin }: WordsProps) {
  const frame = useCurrentFrame()
  return (
    <>
      <skin.Labels labels={labels} style={style} frame={frame} />
      <Titles titles={titles} style={style} frame={frame} skin={skin} />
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
