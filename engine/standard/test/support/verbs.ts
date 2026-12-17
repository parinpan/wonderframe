import type { Action, Beat } from '@wonderframe/core'

/* Short ways to write actions in tests. Films are JSON, and write them out. */

type Seconds = { readonly seconds?: number }
type Side = 'left' | 'right' | 'above' | 'below'

export const attend = (target: string): Action => ({ verb: 'attend', target })

export const run = (target: string, options: { readonly to: string } & Seconds): Action => ({
  verb: 'run',
  target,
  ...options,
})

export const reveal = (target: string, options: { readonly as: string } & Seconds): Action => ({
  verb: 'reveal',
  target,
  ...options,
})

export const annotate = (target: string, words: string, options: { readonly side: Side } & Seconds): Action => ({
  verb: 'annotate',
  target,
  words,
  ...options,
})

export const moveCamera = (on: string, framing: string, options: Seconds = {}): Action => ({
  verb: 'camera',
  on,
  framing,
  ...options,
})

export const at = (when: string | Pick<Beat, 'cue' | 'plusSeconds'>, ...actions: readonly Action[]): Beat =>
  typeof when === 'string' ? { cue: when, actions } : { ...when, actions }
