import { z } from 'zod'
import { NameSchema } from './names'

const OWN = /^\.\/(?!.*\.\.)/
/** In the owner's own folder, so that nobody uses what another owner never offered. */
const OwnFileSchema = z.string().regex(OWN, 'use a file of your own')

const FilesSchema = z.record(NameSchema, OwnFileSchema.regex(/\.ts$/, 'use ./path/to/file.ts'))

/**
 * What a package or a film adds, listed so that nothing has to run to find out. A package puts it under `wonderframe`
 * in its package.json, and a film under `adds` in its project.json. Others use it as `owner/name`.
 */
export const AdditionsSchema = z.strictObject({
  /** Files whose default export is a verb. */
  verbs: FilesSchema.optional(),
  /** Files whose default export is a curve. */
  curves: FilesSchema.optional(),
  /** One JSON file with every phrase, by name. */
  phrases: OwnFileSchema.regex(/\.json$/, 'use ./path/to/file.json').optional(),
  /** Files whose default export is a kind of layer. */
  layers: FilesSchema.optional(),
  /** One JSON file that says what some names mean, in any look. */
  meanings: OwnFileSchema.regex(/\.json$/, 'use ./path/to/file.json').optional(),
  /** For each compositor, files whose default export plays a source of this owner's, by the name of the player. */
  players: z.record(NameSchema, z.record(NameSchema, OwnFileSchema)).optional(),
})
export type Additions = z.infer<typeof AdditionsSchema>

/** A film may move things in its own way. Whole new kinds of picture are for everyone, so they need a package. */
export const FilmAdditionsSchema = AdditionsSchema.omit({ layers: true, players: true, meanings: true })
