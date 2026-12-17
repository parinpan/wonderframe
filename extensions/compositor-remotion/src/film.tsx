import type { ComponentType } from 'react'
import { Composition, getInputProps } from 'remotion'
import { type FilmProps, FilmVideo } from './film-video'
import type { Players } from './player'
import { OWN_PLAYERS } from './players'
import type { Skin } from './skin'
import { Storyboard, storyboardSize } from './storyboard'

export { liveFilmRoot } from './live-film'

/** A Remotion root with one film, in one skin, and its storyboard. The film itself arrives as input props. */
export function filmRoot(skin: Skin, brought: Players): ComponentType {
  // Written by our own compositor in the same command, so it is what it says.
  const props = getInputProps() as unknown as FilmProps
  const { durationInFrames, shots, style } = props
  const players = { ...OWN_PLAYERS, ...brought }
  const { width, height, fps } = style.format
  // Called once, as the entry file loads, so these never change identity.
  // biome-ignore lint/correctness/noComponentHookFactories: see above
  const Film = () => <FilmVideo {...props} skin={skin} players={players} />
  // biome-ignore lint/correctness/noComponentHookFactories: see above
  const Board = () => <Storyboard {...props} skin={skin} players={players} />
  return () => (
    <>
      <Composition
        id="film"
        component={Film}
        durationInFrames={durationInFrames}
        width={width}
        height={height}
        fps={fps}
      />
      <Composition
        id="storyboard"
        component={Board}
        durationInFrames={1}
        fps={fps}
        {...storyboardSize(shots.length, style.format)}
      />
    </>
  )
}
