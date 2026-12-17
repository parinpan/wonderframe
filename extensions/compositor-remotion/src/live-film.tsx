import { type ComponentType, useEffect, useState, useSyncExternalStore } from 'react'
import { AbsoluteFill, Composition, getInputProps, getRemotionEnvironment } from 'remotion'
import { FilmVideo } from './film-video'
import { Latest, type LiveFilmProps } from './latest'
import { Marks } from './marks'
import type { Players } from './player'
import { OWN_PLAYERS } from './players'
import type { Skin } from './skin'

function useLatest(latest: Latest): LiveFilmProps {
  return useSyncExternalStore(latest.subscribe, latest.read, latest.read)
}

/** A Remotion root whose film changes while it plays, without loading the page again. */
export function liveFilmRoot(skin: Skin, brought: Players): ComponentType {
  const latest = new Latest(getInputProps() as unknown as LiveFilmProps)
  const players = { ...OWN_PLAYERS, ...brought }
  // Called once, as the entry file loads, so this never changes identity.
  // biome-ignore lint/correctness/noComponentHookFactories: see above
  const Film = () => {
    const { problems, ...film } = useLatest(latest)
    return (
      <AbsoluteFill>
        <FilmVideo {...film} skin={skin} players={players} />
        <Marks shots={film.shots} style={film.style} problems={problems} />
      </AbsoluteFill>
    )
  }
  return () => {
    const { durationInFrames, style } = useLatest(latest)
    const { width, height, fps } = style.format
    const [isWatched] = useState(() => getRemotionEnvironment().isStudio)
    useEffect(() => {
      if (!isWatched) return
      return latest.follow()
    }, [isWatched])
    return (
      <Composition
        id="film"
        component={Film}
        durationInFrames={durationInFrames}
        width={width}
        height={height}
        fps={fps}
      />
    )
  }
}
