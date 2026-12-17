import type { Control } from '@wonderframe/core'

const HOME = 'home'
const STEADY = { rest: HOME }

/**
 * How the camera may move around the view its framing gave it. Each is measured from that view and keeps its subject,
 * so a verb can arc, rise or push in without knowing where the camera stands. A film writes `stage.orbit`.
 */
const CAMERA_CONTROLS = {
  orbit: { ...STEADY, summary: 'Degrees around the subject, to the right', positions: { [HOME]: 0 }, mix: 'add' },
  rise: { ...STEADY, summary: 'Degrees up and over the subject', positions: { [HOME]: 0 }, mix: 'add' },
  distance: { ...STEADY, summary: 'Times as far away', positions: { [HOME]: 1 }, mix: 'multiply' },
  across: { ...STEADY, summary: 'Picture widths to the right', positions: { [HOME]: 0 }, mix: 'add' },
  up: { ...STEADY, summary: 'Picture heights upwards', positions: { [HOME]: 0 }, mix: 'add' },
  lens: { ...STEADY, summary: 'Times the focal length', positions: { [HOME]: 1 }, mix: 'multiply' },
} satisfies Record<string, Omit<Control, 'target'>>

export const CAMERA_CONTROL_NAMES = Object.keys(CAMERA_CONTROLS)

export function cameraControls(stage: string): Control[] {
  return Object.entries(CAMERA_CONTROLS).map(([name, control]) => ({ ...control, target: `${stage}.${name}` }))
}
