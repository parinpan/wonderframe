import { isAssetId, type AssetId } from '#assets'
import { type NarrationTrack } from '@wonderframe/core'
import { EPISODE_FORMAT, EpisodeTimeline, type SceneTiming } from '#episode'
import { motion, narrationVolume, palette } from '#style'
import { Audio } from '@remotion/media'
import { useMemo } from 'react'
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { ease } from './choreography/ease'
import { Performance } from './choreography/performance'
import { AssetLibrary } from './components/asset-library'
import { Backdrop, Caption } from './components/overlay'
import { useTypeface } from './components/typeface'
import type { StageEpisode, StageScene } from './episode'
import { Orbit } from './templates/orbit'
import type { SceneContext } from './templates/scene-context'
import { SurfaceView } from './templates/surface-view'
import { TrueScale } from './templates/true-scale'

function SceneTemplate({ scene, context }: { scene: StageScene; context: SceneContext }) {
  switch (scene.template) {
    case 'surface-view':
      return <SurfaceView {...scene.props} scene={context} />
    case 'orbit':
      return <Orbit {...scene.props} scene={context} />
    case 'true-scale':
      return <TrueScale {...scene.props} scene={context} />
    default:
      return scene satisfies never
  }
}

function SceneCaption({ timing, frame }: { timing: SceneTiming; frame: number }) {
  const seconds = (frame - timing.speechStartFrame) / EPISODE_FORMAT.fps
  const phrase = timing.speech.captionPhrases({ longest: 48, shortest: 14 }).findLast((candidate) => candidate.startSeconds <= seconds)
  const lingerSeconds = 0.35
  return phrase && seconds < phrase.endSeconds + lingerSeconds ? <Caption>{phrase.text}</Caption> : null
}

function Scene({ scene, timing }: { scene: StageScene; timing: SceneTiming }) {
  const frame = useCurrentFrame()
  const performance = useMemo(
    () => new Performance(scene.performance ?? [], timing.cueFrames),
    [scene.performance, timing.cueFrames],
  )
  const fadeFrames = motion.sceneFadeSeconds * EPISODE_FORMAT.fps
  const covered = scene.opening === 'fade' ? 1 - ease(frame, 0, fadeFrames, 'steady') : 0
  const { durationInFrames, cueFrames } = timing
  return (
    <AbsoluteFill>
      <Backdrop />
      <SceneTemplate scene={scene} context={{ frame, durationInFrames, cueFrames, performance, continuesShot: scene.opening === 'cut' }} />
      <AbsoluteFill style={{ backgroundColor: palette.ink, opacity: covered }} />
      <SceneCaption timing={timing} frame={frame} />
    </AbsoluteFill>
  )
}

function assetsIn(episode: StageEpisode): AssetId[] {
  const named = episode.scenes.flatMap((scene) => Object.values(scene.props))
  return [...new Set(named.filter(isAssetId))]
}

/** Plays a whole episode: scenes in order, each with its own speech and captions. */
export function EpisodeVideo({ episode, track }: { episode: StageEpisode; track: NarrationTrack }) {
  useTypeface()
  const timeline = useMemo(() => new EpisodeTimeline(episode, track), [episode, track])
  const assetIds = useMemo(() => assetsIn(episode), [episode])
  return (
    <AbsoluteFill style={{ backgroundColor: palette.ink }}>
      <AssetLibrary ids={assetIds}>
        {episode.scenes.map((scene, index) => {
          const timing = timeline.scenes[index]
          if (!timing) return null
          const { audioFile } = timing.speech
          return (
            <Sequence key={scene.id} name={scene.id} from={timing.startFrame} durationInFrames={timing.durationInFrames}>
              <Scene scene={scene} timing={timing} />
              {audioFile && (
                <Sequence from={timing.speechStartFrame} layout="none">
                  <Audio src={staticFile(`${episode.id}/${audioFile}`)} volume={narrationVolume} />
                </Sequence>
              )}
            </Sequence>
          )
        })}
      </AssetLibrary>
    </AbsoluteFill>
  )
}
