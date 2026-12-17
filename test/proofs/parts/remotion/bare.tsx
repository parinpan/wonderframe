import type { Skin } from '@wonderframe/compositor-remotion'

/** Draws nothing over the pictures, so that a proof can measure them. */
const skin: Skin = { Captions: () => null, Labels: () => null, Titles: () => null, Finish: () => null }

export default skin
