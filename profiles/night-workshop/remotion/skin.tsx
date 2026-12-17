import '@fontsource-variable/bricolage-grotesque'
import type { Skin } from '@wonderframe/compositor-remotion'
import {
  type CaptionLook,
  FilmStock,
  type FilmStockLook,
  LeaderLabels,
  type LeaderLook,
  SpokenCaptions,
} from '@wonderframe/compositor-remotion/kit'

const CAPTIONS: CaptionLook = {
  enterSeconds: 0.22,
  lingerSeconds: 0.45,
  leaveSeconds: 0.18,
  lightsBeforeSeconds: 0.06,
  litAfterSeconds: 0.08,
  risePx: 14,
  waitingOpacity: 0.5,
  shadeOpacity: 0.62,
  letterSpacing: '-0.022em',
}
const LEADERS: LeaderLook = {
  enterSeconds: 0.3,
  leaveSeconds: 0.23,
  linePx: 4,
  dotPx: 8,
  letterSpacing: '-0.01em',
}
const FILM: FilmStockLook = { grain: 0.22, vignette: 0.34 }

/** Words lit like everything else: cream on night blue, with lamp orange for what is being said. */
const skin: Skin = {
  Captions: (props) => <SpokenCaptions {...props} look={CAPTIONS} />,
  Labels: (props) => <LeaderLabels {...props} look={LEADERS} />,
  Finish: ({ style }) => <FilmStock style={style} look={FILM} />,
}

export default skin
