import type { Quality } from '@wonderframe/core'

interface Cost {
  readonly engine: 'cycles' | 'workbench'
  readonly samples: number
  /** Of full size. */
  readonly percent: number
}

export const QUALITY = {
  board: { engine: 'workbench', samples: 1, percent: 50 },
  draft: { engine: 'cycles', samples: 12, percent: 40 },
  final: { engine: 'cycles', samples: 48, percent: 100 },
} as const satisfies Record<Quality, Cost>
