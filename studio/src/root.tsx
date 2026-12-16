import { EPISODE_FORMAT } from '@wonderframe/core'
import { moonSameSide, moonSameSideProof } from '@wonderframe/episode-moon-same-side'
import { FilmCut, FilmVideo } from '@wonderframe/film'
import { EpisodeVideo } from '@wonderframe/stage'
import { verticalFrame } from '@wonderframe/style'
import { Composition } from 'remotion'

/** Real-time episodes, drawn by React Three Fiber. */
const episodes = [moonSameSide]
/** Films: Blender plates finished in Remotion. Add new ones here. */
const films = [moonSameSideProof]

export function Root() {
  return (
    <>
      {films.map(({ film, track }) => (
        <Composition
          key={film.id}
          id={`${film.episodeId}-${film.id}`}
          component={FilmVideo}
          defaultProps={{ film, track, quality: 'final' }}
          durationInFrames={new FilmCut(film, track).durationInFrames}
          width={verticalFrame.width}
          height={verticalFrame.height}
          fps={verticalFrame.fps}
        />
      ))}
      {episodes.map(({ episode, track }) => (
        <Composition
          key={episode.id}
          id={episode.id}
          component={EpisodeVideo}
          defaultProps={{ episode, track }}
          durationInFrames={episode.durationSeconds * EPISODE_FORMAT.fps}
          {...EPISODE_FORMAT}
        />
      ))}
    </>
  )
}
