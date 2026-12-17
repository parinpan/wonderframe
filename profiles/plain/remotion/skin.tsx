import type { Skin } from '@wonderframe/compositor-remotion'
import { LeaderLabels, PlainTitles, SpokenCaptions } from '@wonderframe/compositor-remotion/kit'

const CAPTIONS = {
  enterSeconds: 0.1,
  lingerSeconds: 0.3,
  leaveSeconds: 0.1,
  lightsBeforeSeconds: 0.06,
  litAfterSeconds: 0.08,
  risePx: 0,
  waitingOpacity: 1,
  shadeOpacity: 0.7,
  letterSpacing: '0',
}

const LEADERS = { enterSeconds: 0.3, leaveSeconds: 0.23, linePx: 3, dotPx: 5, letterSpacing: '0' }

const TITLES = { enterSeconds: 0.3, leaveSeconds: 0.23, letterSpacing: '0' }

const skin: Skin = {
  Captions: (props) => <SpokenCaptions {...props} look={CAPTIONS} />,
  Labels: (props) => <LeaderLabels {...props} look={LEADERS} />,
  Titles: (props) => <PlainTitles {...props} look={TITLES} />,
  Finish: () => null,
}

export default skin
