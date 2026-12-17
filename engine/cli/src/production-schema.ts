import {
  type Catalogue,
  dataOf,
  type GivenFile,
  type Library,
  type Loaded,
  type Production,
  ProductionSchema,
  ShotLayers,
  type Style,
  type Words,
} from '@wonderframe/core'
import { z } from 'zod'

/** What a production could name, so that an editor can offer it. */
export interface KnownNames {
  readonly production: Production
  readonly catalogue: Catalogue
  readonly words: Words
  readonly style: Style
  /** Everything it may use, and what of that it does use, which alone is loaded. */
  readonly library: Library
  readonly loaded: Loaded
  readonly files: Readonly<Record<string, GivenFile>>
}

type Shape = z.core.JSONSchema.BaseSchema

/** The shape of a production for an editor, with the names that exist in this one project. */
export function productionSchemaFor(names: KnownNames): object {
  const { production, catalogue, words, library, loaded } = names
  // What is wrong with a layer is for `wf check` to say. Here it only offers fewer names.
  const layers = production.shots.flatMap((shot) => new ShotLayers(shot, names, () => undefined))
  const controls = layers.flatMap((layer) => layer.controls)
  const known: Readonly<Record<string, readonly string[]>> = {
    Anchor: layers.flatMap(({ all }) => all.flatMap(({ open }) => open.parts)),
    Control: controls.map(({ target }) => target),
    Position: controls.flatMap(({ driver }) => Object.keys(driver.positions)),
    WordsKey: Object.keys(words),
    ResourceId: catalogue.all.map(({ id }) => id),
    CurveName: library.curveNames,
  }

  const named = layers.flatMap(({ all }) => all.flatMap(({ open }) => Object.entries(open.names ?? {})))

  const schema = jsonOf(ProductionSchema)
  const definitions: Record<string, Shape> = { ...schema.$defs }
  const layerShape = definitions.Layer
  definitions.Action = oneOf('verb', library.names, (name) => dataOf(name, loaded), definitions)
  definitions.Layer = oneOf(
    'kind',
    library.layerNames,
    (name) => loaded.layers.get(name)?.data,
    definitions,
    layerShape,
  )
  for (const [id, offered] of [...Object.entries(known), ...byName(named)]) {
    if (offered.length > 0 && definitions[id]) definitions[id] = { enum: [...new Set(offered)].sort() }
  }
  return { ...schema, $defs: definitions }
}

/**
 * One shape for each name: complete where it is loaded, and only the name where it is not. `common` is what every one
 * of them may say. Any definitions that the shapes bring are added to the others.
 */
function oneOf(
  key: string,
  names: readonly string[],
  shapeOf: (name: string) => z.ZodObject | undefined,
  definitions: Record<string, Shape>,
  common: Shape = {},
): Shape {
  const shapes = names.map((name) => {
    const shape = shapeOf(name)
    if (!shape) return { type: 'object' as const, properties: { [key]: { const: name } }, required: [key] }
    const { $defs, $schema: _, ...own } = jsonOf(shape.strict())
    for (const [id, definition] of Object.entries($defs ?? {})) definitions[id] ??= definition
    const properties = { ...common.properties, ...own.properties, [key]: { const: name } }
    return { ...own, properties, required: [key, ...(own.required ?? [])] }
  })
  return { anyOf: shapes }
}

/** Everything that any layer offers under one name, together. */
function byName(offers: readonly (readonly [string, readonly string[]])[]): Map<string, string[]> {
  const all = new Map<string, string[]>()
  for (const [id, offered] of offers) all.set(id, [...(all.get(id) ?? []), ...offered])
  return all
}

/** As a person writes it, before a verb turns it into anything else. */
function jsonOf(shape: z.ZodType): Shape {
  return z.toJSONSchema(shape, { io: 'input' })
}
