import { z } from 'zod'

/** How everything a person names is written. */
export const NameSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower-case-with-dashes')

/** A blank in a phrase is named like the fields around it. */
export const BlankSchema = z.string().regex(/^[a-z][A-Za-z0-9]*$/, 'use aName')

/** `gate.bolt` is the bolt of the gate, and `gate.lamp.flame` the flame of the lamp on it. */
export function splitTarget(target: string): [path: string, name: string] {
  const end = target.lastIndexOf('.')
  return end < 0 ? [target, ''] : [target.slice(0, end), target.slice(end + 1)]
}

/** Whoever in a shot a target belongs to: the first name on its path. */
export function ownerOf(target: string): string {
  return target.split('.')[0] ?? ''
}

/** Looks up a name that a person typed. Every object also answers to names such as `constructor`, which nobody gave it. */
export function lookUp<Value>(names: Readonly<Record<string, Value>>, name: string): Value | undefined {
  return Object.hasOwn(names, name) ? names[name] : undefined
}
