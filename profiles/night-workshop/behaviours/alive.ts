import { defineVerb, NameSchema } from '@wonderframe/core'
import { wander } from '@wonderframe/standard'
import { z } from 'zod'
import acting from './acting.json'
import { hold } from './perform'

/** Drifts between -1 and 1, the same for a frame and a seed every time. */
export type Noise = (frame: number, period: number, seed: number) => number

const SCARF = ['scarf1', 'scarf2', 'scarf3']
const { breathSeconds, breath, hangs, sways, scarf } = acting.alive

/** Never quite still: he breathes and sways, and his scarf blows. Every other performance goes on top of this one. */
export const aliveWith = (noise: Noise) =>
  defineVerb({
    data: z.strictObject({
      who: NameSchema,
      /** How hard it blows. Indoors a little still makes the scarf hang well. */
      wind: z.number().nonnegative(),
      /** Any number. Two with the same one sway together. */
      seed: z.number(),
    }),
    play({ who, wind, seed }, score) {
      const oneBreath = score.framesFor(breathSeconds)
      hold(score, who, breath, (frame) => Math.sin((frame * 2 * Math.PI) / oneBreath))
      hold(score, who, hangs, () => 1)
      for (const [control, sway] of Object.entries(sways)) {
        const period = score.framesFor(sway.seconds)
        hold(score, who, { [control]: sway.by }, (frame) => noise(frame, period, seed + sway.seed))
      }
      const later = score.framesFor(scarf.laterSeconds)
      for (const [index, link] of SCARF.entries()) {
        for (const way of ['tilt', 'nod'] as const) {
          const { leans, by, seconds, seed: its } = scarf[way]
          const period = score.framesFor(seconds)
          const blown = (frame: number) => leans + by * noise(frame - later * (index + 1), period, seed + its)
          hold(score, who, { [`${link}-${way}`]: wind }, blown)
        }
      }
    },
  })

export default aliveWith(wander)
