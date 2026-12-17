import { z } from 'zod'
import { NameSchema } from './names'

/** A level place to put things, centred on the origin, in the scene's own units. */
const LevelSchema = z.strictObject({
  height: z.number(),
  width: z.number().positive(),
  depth: z.number().positive(),
  /** How far from that height a spot may be, and how much of the place must be that level. */
  within: z.number().positive(),
  share: z.number().min(0).max(1),
})
export type Level = z.infer<typeof LevelSchema>

/** What something means, so that a film can ask for it in any look. Each is held to by measuring, not by its name. */
const MeaningSchema = z.strictObject({ summary: z.string().min(1), level: LevelSchema })
export type Meaning = z.infer<typeof MeaningSchema>

/** What a pack says that names mean. Only `fits` can be measured; the rest tells whoever writes a profile or a film. */
export const MeaningsSchema = z.strictObject({
  fits: z.record(NameSchema, MeaningSchema).optional(),
  /** By the kind of name, as schemas call it, such as `Light`: every name, and what a viewer should find there. */
  names: z.record(z.string(), z.record(NameSchema, z.string().min(1))).optional(),
})
export type Meanings = z.infer<typeof MeaningsSchema>

/** What a renderer found when it built something by itself. */
export interface Inspection {
  /** How high it is at each spot, or null where nothing is. */
  readonly heights: readonly (number | null)[]
  /** What its surfaces are for, of those that it has with these options. */
  readonly surfaces: readonly string[]
  /** The same for the lights that it brings along. */
  readonly lamps: readonly string[]
}

/** What is wrong with something that claims to be a level place, in plain words. */
export function unlevel(
  { height, within, share }: Level,
  { heights }: Pick<Inspection, 'heights'>,
): string | undefined {
  const level = heights.filter((found) => found !== null && Math.abs(found - height) <= within)
  const found = heights.length === 0 ? 0 : level.length / heights.length
  if (found >= share) return undefined
  return `only ${Math.round(found * 100)}% of it is level at height ${height}, and ${Math.round(share * 100)}% must be`
}
