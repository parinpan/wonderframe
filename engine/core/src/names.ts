import { z } from 'zod'

/** How everything a person names is written. */
export const NameSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower-case-with-dashes')

/** A blank in a phrase is named like the fields around it. */
export const BlankSchema = z.string().regex(/^[a-z][A-Za-z0-9]*$/, 'use aName')

/** `gate.bolt` is the bolt of the gate. */
export function splitTarget(target: string): [owner: string, name: string] {
  const [owner = '', name = ''] = target.split('.')
  return [owner, name]
}

/** Looks up a name that a person typed. Every object also answers to names such as `constructor`, which nobody gave it. */
export function lookUp<Value>(names: Readonly<Record<string, Value>>, name: string): Value | undefined {
  return Object.hasOwn(names, name) ? names[name] : undefined
}
