import type { Skin } from '@wonderframe/compositor-remotion'
import { LeaderLabels, SpokenCaptions } from '@wonderframe/compositor-remotion/kit'

const CAPTIONS = {
  enterSeconds: 0.1,
  lingerSeconds: 0.3,
  leaveSeconds: 0.1,
  risePx: 0,
  waitingOpacity: 1,
  shadeOpacity: 0.7,
  letterSpacing: '0',
}

const skin: Skin = {
  Captions: (props) => <SpokenCaptions {...props} look={CAPTIONS} />,
  Labels: (props) => <LeaderLabels {...props} look={{ linePx: 3, dotPx: 5, letterSpacing: '0' }} />,
  Finish: () => null,
}

export default skin
