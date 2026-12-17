import { join } from 'node:path'
import { lookUp, NameSchema } from '@wonderframe/core'
import type { StagePlan } from '@wonderframe/standard'
import { z } from 'zod'

/** A recipe is a Python file of the profile's. Everything else it is told comes from here. */
const RecipeSchema = z.looseObject({ recipe: NameSchema })
type Recipe = z.infer<typeof RecipeSchema>

/** Linear red, green and blue, or the name of a colour in the palette. */
const ColourSchema = z.union([NameSchema, z.tuple([z.number(), z.number(), z.number()])])

/** Answers any role that has no surface of its own. */
const ANY = '*'

/** What a profile says about this renderer. Files are relative to the profile's folder. */
export const BlenderLookSchema = z.strictObject({
  /** A folder with the Python package `look`, which has `surfaces`, `lights` and `guides`. */
  recipes: z.string().startsWith('./'),
  palette: z.record(NameSchema, z.string().regex(/^#[0-9a-f]{6}$/)).default({}),
  grade: z.strictObject({
    viewTransform: z.string(),
    contrast: z.string(),
    /** Of a frame. */
    shutter: z.number(),
    bloomStrength: z.number(),
    bloomSize: z.number(),
    bloomThreshold: z.number(),
  }),
  apertureBlades: z.int(),
  /** By what a surface is for. `*` is for any other. */
  surfaces: z.record(z.union([NameSchema, z.literal(ANY)]), RecipeSchema),
  lights: z.record(NameSchema, RecipeSchema),
  /** `null` means that the look answers with nothing, on purpose. */
  guides: z.record(NameSchema, RecipeSchema.nullable()),
  /** Lights that resources bring along, by what they are for. `*` is for any other. `null` leaves them out. */
  lamps: z.record(z.union([NameSchema, z.literal(ANY)]), z.strictObject({ colour: ColourSchema }).nullable()),
})
type Told = z.infer<typeof BlenderLookSchema>

/** The part of a look that one stage uses. All of it, and nothing else, is in the key of its pictures. */
export interface StageLook extends Pick<Told, 'grade' | 'apertureBlades'> {
  readonly surfaces: Readonly<Record<string, Recipe>>
  readonly light: Recipe | null
  readonly guide: Recipe | null
  readonly lamps: Readonly<Record<string, object | null>>
}

/** What something to draw asks a look for. */
export type Asked = Pick<StagePlan, 'light' | 'guide'> & {
  readonly cast: Readonly<Record<string, Pick<StagePlan['cast'][string], 'surfaces'>>>
  /** What each lamp is for that its resources bring along. */
  readonly carried: readonly string[]
}

const PACKAGE = 'look'

export class BlenderLook {
  /** Where Python finds the package `look`. */
  readonly path: string

  constructor(
    private readonly profile: string,
    private readonly told: Told,
    folder: string,
  ) {
    this.path = join(folder, told.recipes)
  }

  /** What a stage asks for and this look does not have, in plain words. */
  lacks({ cast, light, guide, carried }: Asked): string[] {
    const { surfaces, lights, guides, lamps } = this.told
    const missing = [
      ...rolesIn(cast)
        .filter((role) => !this.surface(role))
        .map((role) => known('surface', role, surfaces)),
      ...carried.filter((role) => this.lamp(role) === undefined).map((role) => known('lamp', role, lamps)),
      ...(light === null || lookUp(lights, light) ? [] : [known('light', light, lights)]),
      ...(guide === null || lookUp(guides, guide) !== undefined ? [] : [known('guide', guide, guides)]),
    ]
    return missing.map((what) => `the profile "${this.profile}" has no ${what}`)
  }

  for(stage: Asked): StageLook {
    const [lacking] = this.lacks(stage)
    if (lacking) throw new Error(lacking)
    const { grade, apertureBlades, lights, guides, palette } = this.told
    const { cast, light, guide, carried } = stage
    const used = {
      surfaces: Object.fromEntries(rolesIn(cast).map((role) => [role, this.surface(role)])),
      light: light === null ? null : lights[light],
      guide: guide === null ? null : guides[guide],
      lamps: Object.fromEntries(carried.map((role) => [role, this.lamp(role)])),
    }
    return { grade, apertureBlades, ...(painted(used, palette) as Pick<StageLook, keyof typeof used>) }
  }

  private lamp(role: string): object | null | undefined {
    const its = lookUp(this.told.lamps, role)
    return its === undefined ? lookUp(this.told.lamps, ANY) : its
  }

  private surface(role: string): Recipe | undefined {
    return lookUp(this.told.surfaces, role) ?? lookUp(this.told.surfaces, ANY)
  }
}

/** What every surface of a cast is for. */
function rolesIn(cast: Asked['cast']): string[] {
  return [...new Set(Object.values(cast).flatMap(({ surfaces }) => Object.values(surfaces)))].sort()
}

/** The Python modules that a look is made by. */
export function modulesOf({ surfaces, light, guide }: StageLook): string[] {
  const module = (kind: string, { recipe }: Recipe) => `${PACKAGE}.${kind}.${recipe.replaceAll('-', '_')}`
  return [
    ...Object.values(surfaces).map((recipe) => module('surfaces', recipe)),
    ...(light ? [module('lights', light)] : []),
    ...(guide ? [module('guides', guide)] : []),
  ]
}

function known(what: string, name: string, all: object): string {
  return `${what} "${name}"; it has ${Object.keys(all).join(', ') || 'none'}`
}

/** The same, with every `colour` looked up in the palette, so that a colour nobody uses changes no picture. */
function painted(value: unknown, palette: Readonly<Record<string, string>>): unknown {
  if (Array.isArray(value)) return value.map((item) => painted(item, palette))
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => {
      if (name !== 'colour' || typeof item !== 'string') return [name, painted(item, palette)]
      const colour = lookUp(palette, item)
      if (colour === undefined) throw new Error(`there is no colour "${item}" in the palette`)
      return [name, colour]
    }),
  )
}
