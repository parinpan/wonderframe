import { Audio } from '@remotion/media'
import { type Cut, type CutShot, type Profile, plateName, type Survey } from '@wonderframe/core/production'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { Captions } from './captions'
import { FilmFinish } from './film-finish'
import { Labels } from './labels'
import { useTypeface } from './use-typeface'

/** Everything a film needs, as plain data, so a render is reproducible from its props file. */
export type ProductionProps = {
  readonly cut: Cut
  readonly surveys: readonly Survey[]
  readonly profile: Profile
  /** Plate folders by shot, relative to the served folder. */
  readonly plates: Readonly<Record<string, string>>
}

function Plate({ folder }: { folder: string }) {
  const frame = useCurrentFrame()
  return <Img src={staticFile(`${folder}/${plateName(frame)}`)} style={{ width: '100%', height: '100%' }} />
}

function Words({ shot, survey, profile }: { shot: CutShot; survey: Survey | undefined; profile: Profile }) {
  const frame = useCurrentFrame()
  return (
    <>
      {survey && <Labels shot={shot} survey={survey} profile={profile} frame={frame} />}
      <Captions shot={shot} profile={profile} />
    </>
  )
}

/** Plates, then film stock, then words. Words stay above the grain so they are always crisp. */
export function ProductionVideo({ cut, surveys, profile, plates }: ProductionProps) {
  useTypeface(profile.type)
  return (
    <AbsoluteFill style={{ backgroundColor: profile.colour.ink }}>
      {cut.shots.map(({ scene, startFrame }) => (
        <Sequence key={scene.id} name={scene.id} from={startFrame} durationInFrames={scene.durationInFrames}>
          <Plate folder={plates[scene.id] ?? ''} />
        </Sequence>
      ))}
      <FilmFinish profile={profile} />
      {cut.shots.map((shot, index) => {
        const survey = surveys[index]
        return (
          <Sequence
            key={shot.scene.id}
            name={`${shot.scene.id} words`}
            from={shot.startFrame}
            durationInFrames={shot.scene.durationInFrames}
          >
            <Words shot={shot} survey={survey} profile={profile} />
            {shot.speech.audioFile && (
              <Sequence name="narration" from={shot.speechFrame} layout="none">
                <Audio src={staticFile(shot.speech.audioFile)} volume={profile.narrationVolume} />
              </Sequence>
            )}
          </Sequence>
        )
      })}
    </AbsoluteFill>
  )
}
