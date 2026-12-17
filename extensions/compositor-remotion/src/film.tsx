import type { ComponentType } from 'react'
import { Composition } from 'remotion'
import { type FilmProps, FilmVideo } from './film-video'
import type { Skin } from './skin'
import { Storyboard, storyboardSize } from './storyboard'

/** Props as JSON gives them back: TypeScript cannot see that its tuples and unions survived. */
type SavedProps = { readonly [Name in keyof FilmProps]: unknown }

/** A Remotion root with one film, in one skin, and its storyboard. */
export function filmRoot(skin: Skin, saved: SavedProps): ComponentType {
  const props = saved as FilmProps
  const { cut, style } = props
  const { width, height, fps } = style.format
  // Called once, as the entry file loads, so these never change identity.
  // biome-ignore lint/correctness/noComponentHookFactories: see above
  const Film = () => <FilmVideo {...props} skin={skin} />
  // biome-ignore lint/correctness/noComponentHookFactories: see above
  const Board = () => <Storyboard {...props} skin={skin} />
  return () => (
    <>
      <Composition
        id="film"
        component={Film}
        durationInFrames={cut.durationInFrames}
        width={width}
        height={height}
        fps={fps}
      />
      <Composition
        id="storyboard"
        component={Board}
        durationInFrames={1}
        fps={fps}
        {...storyboardSize(cut.shots.length, style.format)}
      />
    </>
  )
}
