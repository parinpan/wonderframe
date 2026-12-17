import type { Skin } from '@wonderframe/compositor-remotion'
import { Easing, LeaderLabels, PlainTitles, SpokenCaptions } from '@wonderframe/compositor-remotion/kit'

const ARRIVING = Easing.out(Easing.cubic)

const CAPTIONS = {
  enterSeconds: 0.1,
  easing: ARRIVING,
  lingerSeconds: 0.3,
  leaveSeconds: 0.1,
  lightsBeforeSeconds: 0.06,
  litAfterSeconds: 0.08,
  risePx: 0,
  waitingOpacity: 1,
  shade: { opacity: 0.7, height: 2.5, solid: 25 },
  shadows: [
    { downPx: 2, blurPx: 22, opacity: 0.8 },
    { downPx: 1, blurPx: 3, opacity: 1 },
  ],
  letterSpacing: '0',
}

const LEADERS = {
  enterSeconds: 0.3,
  easing: ARRIVING,
  leaveSeconds: 0.23,
  gapPx: 12,
  linePx: 3,
  dotPx: 5,
  letterSpacing: '0',
  shadows: [
    { downPx: 0, blurPx: 18, opacity: 1 },
    { downPx: 1, blurPx: 4, opacity: 1 },
  ],
  lineShadowPx: 5,
}

const TITLES = { enterSeconds: 0.3, leaveSeconds: 0.23, letterSpacing: '0' }

const skin: Skin = {
  Captions: (props) => <SpokenCaptions {...props} look={CAPTIONS} />,
  Labels: (props) => <LeaderLabels {...props} look={LEADERS} />,
  Titles: (props) => <PlainTitles {...props} look={TITLES} />,
  Finish: () => null,
}

export default skin
