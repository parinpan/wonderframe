import type { Driver } from './catalogue'

/** Named like a cast member, so a verb moves the camera as it moves anything else. */
export const CAMERA = 'camera'

const HOME = 'home'
const STEADY = { start: HOME, seconds: 1, ease: 'settle', declare: '' }

/**
 * How the camera may move around the view its framing gave it. Each is measured from that view and keeps its subject,
 * so a verb can arc, rise or push in without knowing where the camera stands.
 */
export const CAMERA_CONTROLS: Readonly<Record<string, Driver>> = {
  turn: { ...STEADY, summary: 'Degrees around the subject, to the right', positions: { [HOME]: 0 }, mix: 'add' },
  rise: { ...STEADY, summary: 'Degrees up and over the subject', positions: { [HOME]: 0 }, mix: 'add' },
  distance: { ...STEADY, summary: 'Times as far away', positions: { [HOME]: 1 }, mix: 'multiply' },
  across: { ...STEADY, summary: 'Picture widths to the right', positions: { [HOME]: 0 }, mix: 'add' },
  up: { ...STEADY, summary: 'Picture heights upwards', positions: { [HOME]: 0 }, mix: 'add' },
  lens: { ...STEADY, summary: 'Times the focal length', positions: { [HOME]: 1 }, mix: 'multiply' },
}
