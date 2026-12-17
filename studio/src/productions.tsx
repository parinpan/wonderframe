import { type ProductionProps, ProductionVideo, Storyboard, storyboardSize } from '@wonderframe/compositor'
import { nightWorkshop } from '@wonderframe/profile-night-workshop'
import '@wonderframe/profile-night-workshop/fonts'
import { Composition, registerRoot } from 'remotion'

/** Filled from the props file `wf` writes for whichever production is being made. */
const empty: ProductionProps = {
  cut: { id: 'none', fps: nightWorkshop.frame.fps, durationInFrames: 1, shots: [] },
  surveys: [],
  profile: nightWorkshop,
  plates: {},
}

function Productions() {
  const { width, height, fps } = nightWorkshop.frame
  return (
    <>
      <Composition
        id="production"
        component={ProductionVideo}
        defaultProps={empty}
        calculateMetadata={({ props: { cut, profile } }) => ({
          durationInFrames: cut.durationInFrames,
          fps: cut.fps,
          width: profile.frame.width,
          height: profile.frame.height,
        })}
        width={width}
        height={height}
        fps={fps}
        durationInFrames={1}
      />
      <Composition
        id="storyboard"
        component={Storyboard}
        defaultProps={empty}
        calculateMetadata={({ props: { cut } }) => storyboardSize(Math.max(1, cut.shots.length))}
        width={width}
        height={height}
        fps={fps}
        durationInFrames={1}
      />
    </>
  )
}

registerRoot(Productions)
