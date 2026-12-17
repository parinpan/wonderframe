import type { Action } from '@wonderframe/core'
import { stagesIn } from '@wonderframe/standard'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { DAYLIGHT, FLAT, InventedWorkspace } from './support/invented-workspace'

/*
 * Proof 4: a phrase, a verb, a curve and a camera move that nobody here has heard of work in pictures, whichever
 * renderer draws them. They come from a pack that exists only in this workspace. Everything else is a copy of the
 * repository, so no file of the engine or of a renderer has changed.
 */

const ADDS = {
  verbs: { stand: './stand.ts', watch: './watch.ts' },
  curves: { thud: './thud.ts' },
  phrases: './phrases.json',
}
const FILES = {
  'thud.ts': 'export default (share: number) => (share < 1 ? 0 : 1)',
  /** Holds any control a given distance from where it would be. */
  'stand.ts': `
    import { ControlSchema, defineVerb } from '@wonderframe/core'
    import { z } from 'zod'
    export default defineVerb({
      data: z.strictObject({ target: ControlSchema, by: z.number() }),
      play: ({ target, by }, score) => score.control(target).layer(() => by),
    })`,
  /** Turns as far as something else is high, some frames late. */
  'watch.ts': `
    import { PartSchema, ControlSchema, defineVerb } from '@wonderframe/core'
    import { z } from 'zod'
    export default defineVerb({
      data: z.strictObject({ target: ControlSchema, on: PartSchema, late: z.number() }),
      play({ target, on, late }, score) {
        const place = score.place(on, { lateFrames: late })
        score.control(target).layer((frame) => place(frame - late)[2])
      },
    })`,
  'phrases.json': JSON.stringify({
    bounce: {
      summary: 'Up, and down again',
      blanks: { what: 'text', seconds: 'number' },
      steps: [
        { actions: [{ verb: 'run', target: '{what}', to: 'up', seconds: '{seconds}', curve: 'tricks/thud' }] },
        {
          afterSeconds: ['{seconds}'],
          actions: [{ verb: 'run', target: '{what}', to: 'down', seconds: '{seconds}', curve: 'snap' }],
        },
      ],
    },
  }),
}

const LATE = 5
const stand = (target: string, by: number): Action => ({ verb: 'tricks/stand', target, by })
const FILMS: Readonly<Record<string, readonly Action[]>> = {
  still: [stand('ball.spin', 0)],
  far: [stand('stage.distance', 2)],
  zoomed: [stand('stage.lens', 2)],
  aside: [stand('stage.across', 0.25)],
  raised: [stand('stage.up', 0.1)],
  around: [stand('stage.orbit', 40), stand('stage.rise', 30)],
  alive: [
    { verb: 'tricks/bounce', what: 'other.hop', seconds: 0.4 },
    { verb: 'tricks/watch', target: 'ball.spin', on: 'other.whole', late: LATE },
  ],
}

describe.each(['blender', 'flat'])('in %s', (renderer) => {
  let workspace: InventedWorkspace
  beforeAll(async () => {
    const chosen = {
      profile: 'daylight',
      framing: 'far',
      format: 'social/vertical',
      reviews: [],
      packs: ['tricks'],
      seconds: 2,
      renderer,
    }
    workspace = await InventedWorkspace.of(Object.entries(FILMS).map(([id, actions]) => ({ id, actions, ...chosen })))
    await workspace.plantProfile(DAYLIGHT)
    await workspace.plantExtension(FLAT)
    await workspace.plantPack('tricks', ADDS, FILES)
  })
  afterAll(() => workspace.remove())

  /** Where the ball is in the picture when the film opens. */
  async function ballIn(id: string) {
    const studio = await workspace.studio(id)
    const { surveys } = await studio.survey()
    const [left, top, right, bottom] = surveys[0]?.parts['ball.whole']?.[0] ?? [0, 0, 0, 0]
    return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left }
  }

  test('the camera moves around its view by what its units say', async () => {
    const [still, far, zoomed, aside, raised, around] = [
      await ballIn('still'),
      await ballIn('far'),
      await ballIn('zoomed'),
      await ballIn('aside'),
      await ballIn('raised'),
      await ballIn('around'),
    ]
    expect(far.width / still.width).toBeCloseTo(0.5, 1)
    expect(zoomed.width / still.width).toBeCloseTo(2, 1)
    // The camera goes right by a quarter of the picture, so the ball goes left; it goes up, so the ball goes down.
    expect(aside.x - still.x).toBeCloseTo(-0.25 * 1080, -1)
    expect(raised.y - still.y).toBeCloseTo(0.1 * 1920, -1)
    expect(Math.abs(around.width / still.width - 1)).toBeLessThan(0.1)
  })

  test('and they come from that pack alone: a film without it has none of them', async () => {
    const file = 'projects/alive/project.json'
    const choose = (packs: string[]) => workspace.rewrite(file, (choices: object) => ({ ...choices, packs }))
    await choose([])
    const refusal = String(await (await workspace.studio('alive')).compile().catch((error: unknown) => error))
    await choose(['tricks'])
    for (const name of ['tricks/bounce', 'tricks/watch']) expect(refusal).toContain(name)
  })

  test('a verb follows something where the renderer measured it, late', async () => {
    const studio = await workspace.studio('alive')
    const [stage] = (await studio.compile()).shots.flatMap(stagesIn)
    const spin = stage?.controls.ball?.spin ?? []
    const hop = stage?.controls.other?.hop ?? []
    expect(Math.max(...hop)).toBe(1)
    const rests = spin[0] ?? 0
    // Where the other ball was a moment ago, by its own arithmetic: 0.4 higher when it has hopped.
    for (const [index, turned] of spin.entries()) expect(turned).toBeCloseTo(rests + 0.4 * (hop[index - LATE] ?? 0), 5)
  })
})
