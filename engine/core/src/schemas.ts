import { z } from 'zod'
import { WfError } from './errors'

export const NameSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower-case-with-dashes')
const idOf = (kind: string) => z.string().regex(new RegExp(`^${kind}:[a-z][a-z0-9-]*$`), `use ${kind}:<name>`)
export const AssetIdSchema = z.string().regex(/^asset:[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/, 'use asset:<category>/<name>')
export const CapabilityIdSchema = idOf('capability')
export const WorkflowIdSchema = idOf('workflow')
export const FormatIdSchema = idOf('format')
export const RoleIdSchema = idOf('role')

const Scalar = z.union([z.number(), z.string(), z.boolean()])
export type Value = number | string | boolean

/** A thing that can be set. A creative one has no default, so that nobody gets a taste they did not choose. */
export const DeclSchema = z
  .strictObject({
    type: z.enum(['number', 'string', 'boolean', 'colour']),
    default: Scalar.optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    /** `look` enters the look key; `motion` does not. */
    affects: z.enum(['look', 'motion']),
    creative: z.boolean().optional(),
    /** A rendering quality setting: it changes a picture's cost and finish, not what was approved. */
    quality: z.boolean().optional(),
  })
  .refine((decl) => !(decl.creative && decl.default !== undefined), 'a creative setting has no default')
export type Decl = z.infer<typeof DeclSchema>

/** A path below the resource's folder: no root, no `..`, forward slashes. */
const ContainedPath = z
  .string()
  .regex(/^(?!\/)(?!.*(^|\/)\.\.?(\/|$))[^\\]+$/, 'it must stay inside the resource folder')

const BuildSchema = z
  .strictObject({ capability: CapabilityIdSchema, entry: ContainedPath, files: z.array(ContainedPath) })
  .refine((build) => build.files.includes(build.entry), 'the entry is one of the declared files')

export const AssetSchema = z
  .strictObject({
    id: AssetIdSchema,
    category: NameSchema,
    build: BuildSchema.optional(),
    parameters: z.record(NameSchema, DeclSchema).optional(),
    variants: z.record(NameSchema, z.record(NameSchema, Scalar)).optional(),
  })
  .refine((asset) => asset.id.startsWith(`asset:${asset.category}/`), 'the category is the one in the id')
export type Asset = z.infer<typeof AssetSchema>

const Bindings = z.record(RoleIdSchema, z.string())
const Settings = z.record(CapabilityIdSchema, z.record(NameSchema, Scalar))
/** An address such as `asset:a/b.values.size`, or an asset id with `{ values }`. */
const Customize = z.record(z.string(), z.union([Scalar, z.strictObject({ values: z.record(NameSchema, Scalar) })]))
const Variants = z.record(AssetIdSchema, NameSchema)
const Later = z.record(z.string(), z.unknown())

/** A creative world. Every part is stated, even when empty. */
export const ProfileSchema = z.strictObject({
  register: Bindings,
  configure: Settings,
  compose: Later,
  customize: Customize,
  variant: Variants,
})
export type Profile = z.infer<typeof ProfileSchema>

export const ShotSchema = z.strictObject({
  id: NameSchema,
  seconds: z.number().positive(),
  configure: Settings.optional(),
  customize: Customize.optional(),
})
export type Shot = z.infer<typeof ShotSchema>

/** One production: its choices and its shots. */
export const ProjectSchema = z.strictObject({
  id: NameSchema,
  workflow: WorkflowIdSchema,
  profile: NameSchema,
  register: Bindings,
  configure: Settings,
  compose: Later,
  customize: Customize,
  variant: Variants,
  shots: z.array(ShotSchema),
})
export type Project = z.infer<typeof ProjectSchema>

export const WorkflowSchema = z.strictObject({
  id: WorkflowIdSchema,
  roles: z.record(
    RoleIdSchema,
    z
      .strictObject({
        kind: z.enum(['asset', 'capability', 'format']),
        required: z.boolean(),
        /** What a capability bound here must provide. */
        provides: NameSchema.optional(),
      })
      .refine((role) => (role.kind === 'capability') === (role.provides !== undefined), {
        message: 'a capability role, and only it, says what must be provided',
      }),
  ),
  /** The role whose binding says what comes out. */
  output: RoleIdSchema,
})
export type Workflow = z.infer<typeof WorkflowSchema>

export const FormatSchema = z.strictObject({
  id: FormatIdSchema,
  width: z.int().positive(),
  height: z.int().positive(),
  fps: z.int().positive(),
})
export type Format = z.infer<typeof FormatSchema>

/** A shared default is refused when it is loaded, wherever it is declared. */
export function checkDecls(owner: string, decls: Record<string, unknown>): Record<string, Decl> {
  return Object.fromEntries(
    Object.entries(decls).map(([name, decl]) => {
      const parsed = DeclSchema.safeParse(decl)
      if (parsed.success) return [name, parsed.data]
      throw new WfError('WF-E-DATA', `${owner} declares "${name}" wrongly:\n${z.prettifyError(parsed.error)}`)
    }),
  )
}
