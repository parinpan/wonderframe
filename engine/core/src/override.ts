import { z } from 'zod'
import { NameSchema } from './names'

/** Who a profile is, and whether its owner approved it, is not for a film to say. */
const ITS_OWN = ['id', 'version', 'status']

/** One film's adjustment to one profile. It never reaches the profile, and means nothing in another look. */
export const OverrideSchema = z.strictObject({
  profile: NameSchema,
  /** The names on the way to a value, such as `layers.stage.creeps.slow`. */
  path: z
    .string()
    .regex(/^[^.]+(\.[^.]+)*$/, 'use names with dots between them')
    .refine((path) => !ITS_OWN.includes(path.split('.')[0] ?? ''), 'only the profile itself may say that'),
  value: z.json(),
  why: z.string().min(10, 'say why, for whoever wonders later'),
})
export type Override = z.infer<typeof OverrideSchema>

type Told = Readonly<Record<string, unknown>>

/** What a profile says, as one film adjusts it. The profile is left as it was. */
export function adjusted(told: unknown, overrides: readonly Override[]): unknown {
  return overrides.reduce((sofar, { path, value }) => replaced(sofar, path.split('.'), value, path), told)
}

function replaced(told: unknown, [name, ...rest]: readonly string[], value: unknown, path: string): unknown {
  if (name === undefined) return value
  // Only what is there can be adjusted. Anything else is a misspelt name, or a choice for the profile to make.
  if (!isNamed(told) || !Object.hasOwn(told, name)) {
    throw new Error(`there is no "${path}" to override; nothing is called "${name}" there`)
  }
  return { ...told, [name]: replaced(told[name], rest, value, path) }
}

function isNamed(value: unknown): value is Told {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
