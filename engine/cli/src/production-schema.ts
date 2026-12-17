import {
  type ActionLibrary,
  type ActionSet,
  CAMERA,
  CAMERA_CONTROLS,
  type Catalogue,
  dataOf,
  type Production,
  ProductionSchema,
  type Words,
} from '@wonderframe/core'
import { z } from 'zod'

/** What a production could name, so that an editor can offer it. */
export interface KnownNames {
  readonly production: Production
  readonly catalogue: Catalogue
  readonly words: Words
  readonly framings: readonly string[]
  /** Everything it may use, and what of that it does use, which alone is loaded. */
  readonly library: ActionLibrary
  readonly actions: ActionSet
}

/** The shape of a production for an editor, with the names that exist in this one project. */
export function productionSchemaFor(names: KnownNames): object {
  const { production, catalogue, words, framings, library, actions } = names
  const cast = production.shots.flatMap((shot) =>
    Object.entries({ ...shot.cast, set: shot.set }).map(([alias, { id }]) => ({ alias, resource: catalogue.find(id) })),
  )
  const namesOf = (kind: 'anchors' | 'drivers') =>
    cast.flatMap(({ alias, resource }) => Object.keys(resource?.[kind] ?? {}).map((name) => `${alias}.${name}`))
  const positions = catalogue.all.flatMap(({ drivers }) =>
    Object.values(drivers).flatMap((driver) => Object.keys(driver.positions)),
  )
  const known: Readonly<Record<string, readonly string[]>> = {
    Anchor: namesOf('anchors'),
    Control: [...namesOf('drivers'), ...Object.keys(CAMERA_CONTROLS).map((name) => `${CAMERA}.${name}`)],
    Position: positions,
    Framing: framings,
    WordsKey: Object.keys(words),
    ResourceId: catalogue.all.map(({ id }) => id),
    CurveName: library.curveNames,
  }

  const schema = jsonOf(ProductionSchema)
  const used = library.names.flatMap((name) => dataOf(name, actions)?.extend({ verb: z.literal(name) }) ?? [])
  const unused = library.names.filter((name) => !dataOf(name, actions)).map((name) => ({ const: name }))
  for (const shape of used) Object.assign(schema.$defs ?? {}, jsonOf(shape).$defs)
  const shapes = used.map((shape) => ({ ...jsonOf(shape), $schema: undefined, $defs: undefined }))
  const open = { type: 'object' as const, properties: { verb: { anyOf: unused } }, required: ['verb'] }
  schema.$defs = { ...schema.$defs, Action: { anyOf: unused.length > 0 ? [...shapes, open] : shapes } }
  for (const [id, names] of Object.entries(known)) {
    if (names.length > 0 && schema.$defs?.[id]) schema.$defs[id] = { enum: [...new Set(names)].sort() }
  }
  return schema
}

/** As a person writes it, before a verb turns it into anything else. */
function jsonOf(shape: z.ZodType) {
  return z.toJSONSchema(shape, { io: 'input' })
}
