import { z } from 'zod'
import { CurveNameSchema } from './action'
import { NameSchema } from './names'
import { Approval } from './shared-default'

/** Such as `kitchen/kettle`: a pack, a profile or a film, and what it calls the thing. */
const OwnedIdSchema = z.string().regex(/^[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/, 'use owner/name')
export const ResourceIdSchema = OwnedIdSchema.meta({ id: 'ResourceId' })
/** What something means, whoever made it. */
export const MeaningIdSchema = OwnedIdSchema.meta({ id: 'MeaningId' })
/** What a surface is for, in words, such as `pair a`. The look decides what it is made of. */
const RoleSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower-case-with-dashes')

const PlaceSchema = z.tuple([z.number(), z.number(), z.number()])

/** Where something stands, seen from what it stands on. Left out, it stands right there, upright and as it is. */
export const StandShape = {
  at: PlaceSchema.optional(),
  /** In degrees, around x, then y, then z. */
  turn: PlaceSchema.optional(),
  size: z.number().positive().optional(),
}

const NO_CHANGE: Readonly<Record<string, number>> = { add: 0, multiply: 1 }

/** Something that can be moved, and what its named positions mean. */
export const MovableSchema = z
  .strictObject({
    summary: z.string().min(1),
    positions: z
      .record(NameSchema, z.number())
      .refine((positions) => Object.keys(positions).length > 0, 'name at least one position'),
    /**
     * The position that changes nothing: 0 where layers add, 1 where they multiply. It is nobody's taste, so a film that
     * says nothing begins there, and nobody has to approve it.
     */
    rest: NameSchema.optional(),
    /** Whether it can be told one thing at a time, or layers `add` to it or `multiply` it. */
    mix: z.enum(['exclusive', 'add', 'multiply']),
    /** Set where moving it bends the facts, so that a film can own up to it. */
    declare: z.string().min(1).optional(),
    /** For films that say nothing. Without it, they must. */
    default: z
      .strictObject({
        start: NameSchema.optional(),
        seconds: z.number().positive().optional(),
        curve: CurveNameSchema.optional(),
        ...Approval,
      })
      .optional(),
  })
  .refine(
    ({ rest, positions, mix }) => rest === undefined || (has(positions, rest) && positions[rest] === NO_CHANGE[mix]),
    'it can rest only where nothing changes: at a position of 0 where layers add, or of 1 where they multiply',
  )
  .refine(
    ({ rest, default: shared }) => rest === undefined || shared?.start === undefined,
    'it begins where it rests, so a "start" under "default" would never be used',
  )
export type ControlDefinition = z.infer<typeof MovableSchema>

const OptionSchema = z.strictObject({
  values: z.array(z.string().min(1)).min(1),
  default: z.strictObject({ value: z.string(), ...Approval }).optional(),
})
export type OptionDefinition = z.infer<typeof OptionSchema>

const described = z.record(NameSchema, z.string().min(1))
const chosenOptions = z.record(NameSchema, z.string())

/** What a surface is for and where it is. Some also give a look something to paint with, such as how wet each spot is. */
const SurfaceSchema = z.union([
  z.string().min(1),
  z.strictObject({
    summary: z.string().min(1),
    /** Each is a number for every spot, from 0 to 1. */
    gives: described.refine((given) => Object.keys(given).length > 0, 'leave "gives" out if it gives nothing'),
  }),
])
export type SurfaceDefinition = z.infer<typeof SurfaceSchema>

const common = {
  summary: z.string().min(1),
  tags: z.array(z.string()).optional(),
  /** Where its facts come from. */
  sources: z.array(z.url()).optional(),
  licence: z.string().min(1),
  note: z.string().optional(),
}

/** Something with a shape of its own. */
const ShapeFields = z.strictObject({
  ...common,
  /** What a film may point at, light or follow. */
  parts: described,
  controls: z.record(NameSchema, MovableSchema).optional(),
  /** Where something else may stand, and move along. */
  marks: described.optional(),
  /** What each surface is for, and where it is. */
  surfaces: z.record(RoleSchema, SurfaceSchema),
  /** What each light that it brings along is for. The look decides its colour, and may leave it out. */
  lamps: z.record(RoleSchema, z.string().min(1)).optional(),
  options: z.record(NameSchema, OptionSchema).optional(),
  /** Ways to show what a part hides: the control, and the position to run it to. */
  reveals: z
    .record(NameSchema, z.record(NameSchema, z.strictObject({ control: NameSchema, to: NameSchema })))
    .optional(),
  /** What it claims to mean. That is measured, never believed. */
  fits: z.array(MeaningIdSchema).optional(),
  /**
   * Others it is built from, each on one of its own marks. `"{finish}"` hands on whatever is chosen for its own option
   * `finish`.
   */
  contains: z
    .record(
      NameSchema,
      z.strictObject({ id: ResourceIdSchema, options: chosenOptions.optional(), on: NameSchema, ...StandShape }),
    )
    .optional(),
  /** Others whose forms its own forms build on, without containing them: houses drawn with another's code. */
  uses: z.array(ResourceIdSchema).optional(),
  /** Files that its forms open, beside this one. */
  data: z.array(z.string().regex(/^\.\/(?!.*\.\.)/, 'use a file beside this one')).optional(),
  /** Ways to draw it, and the file for each. Renderers say which they can read. */
  forms: z
    .record(NameSchema, z.string().regex(/^\.\/(?!.*\.\.)/, 'use a file beside this one'))
    .refine((forms) => Object.keys(forms).length > 0, 'nothing could draw it'),
})

type ShapeFields = z.infer<typeof ShapeFields>

function has(names: object | undefined, name: string): boolean {
  return Object.hasOwn(names ?? {}, name)
}

function inReveals({ parts, controls, reveals = {} }: ShapeFields): string[] {
  return Object.entries(reveals).flatMap(([part, ways]) => [
    ...(has(parts, part) ? [] : [`it reveals "${part}", which is not one of its parts`]),
    ...Object.values(ways)
      .filter(({ control, to }) => !(has(controls, control) && has(controls?.[control]?.positions, to)))
      .map(({ control, to }) => `it reveals "${part}" with "${control}" at "${to}", which it does not have`),
  ])
}

function inControls({ controls = {} }: ShapeFields): string[] {
  return Object.entries(controls).flatMap(([name, { positions, default: usual }]) =>
    usual?.start === undefined || has(positions, usual.start)
      ? []
      : [`"${name}" starts at "${usual.start}", which is not one of its positions`],
  )
}

function inContents({ contains = {}, marks, options }: ShapeFields): string[] {
  return Object.entries(contains).flatMap(([name, { on, options: told = {} }]) => [
    ...(has(marks, on) ? [] : [`"${name}" stands on "${on}", which is not one of its marks`]),
    ...Object.values(told)
      .map(handedOn)
      .filter((option) => option !== undefined && !has(options, option))
      .map((option) => `it hands "${option}" on to "${name}", which is not one of its options`),
  ])
}

/** The option that a value such as `"{finish}"` stands for. */
export function handedOn(value: string): string | undefined {
  return /^\{(.+)\}$/.exec(value)?.[1]
}

function inOptions({ options = {} }: ShapeFields): string[] {
  return Object.entries(options).flatMap(([name, { values, default: usual }]) =>
    usual && !values.includes(usual.value) ? [`"${name}" cannot be "${usual.value}"`] : [],
  )
}

const ShapedSchema = ShapeFields.superRefine((shaped, context) => {
  for (const complaints of [inReveals, inControls, inContents, inOptions]) {
    for (const complaint of complaints(shaped)) context.addIssue(complaint)
  }
})
export type Shaped = z.infer<typeof ShapedSchema>

/** Somebody else's shape, dressed for one world. It has no shape of its own, and dresses nothing that is dressed. */
const DressedSchema = z.strictObject({
  ...common,
  from: ResourceIdSchema,
  /** Options it settles. Films may choose the others. */
  options: chosenOptions.optional(),
  /** Surfaces that this world gives another purpose, such as `paint` to `weathered-paint`. */
  surfaces: z.record(RoleSchema, RoleSchema).optional(),
  fits: z.array(MeaningIdSchema).optional(),
})
export type Dressed = z.infer<typeof DressedSchema>

/**
 * What `resources/<name>/resource.json` says. It names no renderer's settings and runs nothing, so a library can be
 * read and searched without starting anything.
 */
export const ResourceSchema = z.unknown().transform((told, context) => {
  const isDressed = typeof told === 'object' && told !== null && 'from' in told
  const { data, error } = (isDressed ? DressedSchema : ShapedSchema).safeParse(told)
  if (data) return data
  context.issues.push(...error.issues.map((issue) => ({ ...issue, input: told }) as never))
  return z.NEVER
})
export type ResourceDefinition = Shaped | Dressed

/** A definition, who owns it and where it is kept. */
export interface Resource<Definition extends ResourceDefinition = ResourceDefinition> {
  readonly id: string
  /** Absolute. Everything it consists of is in here. */
  readonly folder: string
  readonly definition: Definition
}

export function isDressed(resource: Resource): resource is Resource<Dressed> {
  return 'from' in resource.definition
}

/** The resources that one is made of directly. */
/** Every resource whose files this one's drawing may read: what it dresses, contains or uses. */
export function madeOf({ definition }: Resource): string[] {
  if ('from' in definition) return [definition.from]
  return [...Object.values(definition.contains ?? {}).map(({ id }) => id), ...(definition.uses ?? [])]
}

/** Every resource a film uses, by id. */
export class Catalogue {
  private readonly byId: ReadonlyMap<string, Resource>

  constructor(resources: readonly Resource[]) {
    this.byId = new Map(resources.map((resource) => [resource.id, resource]))
  }

  get all(): readonly Resource[] {
    return [...this.byId.values()]
  }

  find(id: string): Resource | undefined {
    return this.byId.get(id)
  }
}

/** Whether every term appears somewhere in what a resource says of itself. */
export function isAbout({ id, definition }: Resource, terms: readonly string[]): boolean {
  const { summary, tags = [] } = definition
  const named = 'from' in definition ? [] : [definition.parts, definition.controls, definition.marks]
  const text = [id, summary, ...tags, ...named.flatMap((names) => Object.keys(names ?? {}))].join(' ').toLowerCase()
  return terms.every((term) => text.includes(term.toLowerCase()))
}
