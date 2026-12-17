/* For verbs and curves written elsewhere: how the engine's own movements go, and a way to wander. */

export { default as cruise } from './curves/cruise'
export { default as settle } from './curves/settle'
export { default as snap, snapWith } from './curves/snap'
/* For whoever puts a library together by hand, as a test does. */
export { default as stageLayer } from './layers/stage'
export { type StagePen, stagePen } from './stage/pen'

/* For renderers that draw stages, and for reviews that look at what happens on one. */
export {
  type CameraMove,
  type Framing,
  type ResolvedPart,
  STAGE,
  type StagePlan,
  stagePlanOf,
  stagesIn,
  type Travelling,
} from './stage/plan'
export { wander } from './wander'
