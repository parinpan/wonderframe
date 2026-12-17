import type { Additions } from '@wonderframe/core'

/*
 * A medium that nobody here has heard of: a bar that fills up, drawn live by a player of its own. It makes no files.
 * Like anyone else's, it comes as a pack.
 */

/** As the film gives it, so no code chooses a colour. */
export const BAR = [200, 40, 80] as const
const SEE_THROUGH = 0.5

export const GAUGES: Additions = {
  layers: { bar: './bar.ts' },
  players: { remotion: { bar: './player.tsx' } },
  verbs: { dim: './dim.ts' },
}

const LAYER = `
  import { defineLayer } from '@wonderframe/core'
  import { z } from 'zod'
  const FILLS = { summary: 'How full it is', positions: { empty: 0, full: 1 }, start: 'empty', mix: 'exclusive', declare: '' }
  export default defineLayer({
    data: z.strictObject({ colour: z.string() }),
    open: ({ colour }, { name }) => ({
      members: [],
      parts: [name + '.whole'],
      controls: [{ target: name + '.level', driver: FILLS }],
      finish: ({ frames, track }) => ({
        plan: null,
        source: {
          player: 'gauges/bar',
          files: {},
          isKept: true,
          data: { colour, first: frames.first, levels: track(name + '.level') },
        },
      }),
    }),
  })`

const PLAYER = `
  import type { PlayerProps } from '@wonderframe/compositor-remotion'
  interface Bar { readonly colour: string; readonly first: number; readonly levels: readonly number[] }
  export default function BarPlayer({ data, frame, size }: PlayerProps) {
    const { colour, first, levels } = data as Bar
    const width = (levels[frame - first] ?? 0) * size.width
    return <div style={{ position: 'absolute', width, height: size.height, backgroundColor: colour }} />
  }`

const DIM = `
  import { ControlSchema, defineVerb } from '@wonderframe/core'
  import { z } from 'zod'
  export default defineVerb({
    data: z.strictObject({ target: ControlSchema, to: z.number() }),
    play: ({ target, to }, score) => score.control(target).layer(() => to),
  })`

export const GAUGE_FILES = { 'bar.ts': LAYER, 'player.tsx': PLAYER, 'dim.ts': DIM }

/** A mistake: it draws where it has got to, which depends on how often it was asked. */
export const FORGETFUL_PLAYER = PLAYER.replace('export default', 'let asked = 0\n  export default')
  .replace('const width =', 'asked += 1\n    const left = (asked * 97) % size.width\n    const width =')
  .replace("position: 'absolute', width", "position: 'absolute', left, width")

const FILL = { verb: 'run', target: 'bar.level', to: 'full', seconds: 0.5, curve: 'cruise' }

/** A bar in the middle of the picture, seen through half of itself and cut to an ellipse. */
export const BAR_AREA = { left: 0.25, top: 0.375, width: 0.5, height: 0.25 }
export const BAR_LAYER = {
  kind: 'gauges/bar',
  colour: `rgb(${BAR.join(' ')})`,
  area: BAR_AREA,
  mask: { shape: 'ellipse' },
}
export const BAR_ACTIONS = [FILL, { verb: 'gauges/dim', target: 'bar.opacity', to: SEE_THROUGH }]
