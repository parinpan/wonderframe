import type { Capability } from '@wf/core'

/** A renderer that renders nothing. It exists to exercise the capability contract. */
const stub: Capability = {
  id: 'capability:stub-renderer',
  provides: ['renderer'],
  settings: {
    samples: { type: 'number', default: 16, min: 1, affects: 'look', quality: true },
    mood: { type: 'string', creative: true, affects: 'look' },
  },
  units: (plan) =>
    plan.shots.map((shot) => ({
      id: shot.id,
      kind: 'stub',
      command: 'stub',
      args: [String(shot.from), String(shot.frames)],
      inputs: [],
      outputs: { dir: shot.id, expected: [] },
    })),
  runtime: { commands: {}, fingerprint: [] },
}

export default stub
