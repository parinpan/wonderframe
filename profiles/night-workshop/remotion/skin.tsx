import '@fontsource-variable/bricolage-grotesque'
import type { Skin } from '@wonderframe/compositor-remotion'
import {
  type CaptionLook,
  Easing,
  FilmStock,
  type FilmStockLook,
  LeaderLabels,
  type LeaderLook,
  SpokenCaptions,
} from '@wonderframe/compositor-remotion/kit'

const ARRIVING = Easing.out(Easing.cubic)

const CAPTIONS: CaptionLook = {
  enterSeconds: 0.22,
  easing: ARRIVING,
  lingerSeconds: 0.45,
  leaveSeconds: 0.18,
  lightsBeforeSeconds: 0.06,
  litAfterSeconds: 0.08,
  risePx: 14,
  waitingOpacity: 0.5,
  shade: { opacity: 0.62, height: 2.5, solid: 25 },
  shadows: [
    { downPx: 2, blurPx: 22, opacity: 0.8 },
    { downPx: 1, blurPx: 3, opacity: 1 },
  ],
  letterSpacing: '-0.022em',
}
const LEADERS: LeaderLook = {
  enterSeconds: 0.3,
  easing: ARRIVING,
  leaveSeconds: 0.23,
  gapPx: 12,
  linePx: 4,
  dotPx: 8,
  letterSpacing: '-0.01em',
  shadows: [
    { downPx: 0, blurPx: 18, opacity: 1 },
    { downPx: 1, blurPx: 4, opacity: 1 },
  ],
  lineShadowPx: 5,
}
const FILM: FilmStockLook = {
  grain: { opacity: 0.22, frequency: 0.82, octaves: 2 },
  vignette: { opacity: 0.34, width: 78, height: 70, middle: 48, clear: 55 },
}

/** Words lit like everything else: cream on night blue, with lamp orange for what is being said. */
const skin: Skin = {
  Captions: (props) => <SpokenCaptions {...props} look={CAPTIONS} />,
  Labels: (props) => <LeaderLabels {...props} look={LEADERS} />,
  Finish: ({ style }) => <FilmStock style={style} look={FILM} />,
}

export default skin
