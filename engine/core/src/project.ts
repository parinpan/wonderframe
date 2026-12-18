import { z } from 'zod'
import type { Library } from './action'
import { FilmAdditionsSchema } from './additions'
import type { Compositor, Narrator, Renderer, ResourceOwner, Review } from './extensions'
import type { Format } from './format'
import type { Meaning } from './meaning'
import { NameSchema } from './names'
import { OverrideSchema } from './override'
import type { Profile } from './profile'

/** Plain words for a choice nobody made. There are no defaults, so every gap is an error. */
const choiceOf = (what: string) => ({
  error: ({ input }: { readonly input?: unknown }) =>
    input === undefined ? `it does not choose a ${what}` : undefined,
})

/** What `project.json` says: one independent production, and every choice it makes, by name. */
export const ProjectSchema = z.strictObject({
  id: NameSchema,
  summary: z.string().min(1),
  /** Names that belong only to this film, such as its characters. Shared code may not use them. */
  keywords: z.array(z.string()),
  profile: z.string(choiceOf('profile')),
  /** Such as `social/vertical`: a package of formats, and one of them. */
  format: z.string(choiceOf('format')).regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'use package/format'),
  /** Which file in `words/` to speak and write. */
  language: z.string(choiceOf('language')).regex(/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/, 'use a language such as en or pt-BR'),
  /** Whatever draws its layers. A film of words and pictures needs none, which is a choice too. */
  renderers: z.array(z.string(), choiceOf('renderer')),
  compositor: z.string(choiceOf('compositor')),
  /** `null` for a project that has no voice, or none yet. */
  narrator: z.string(choiceOf('narrator')).nullable(),
  /** Standards this project must meet. An empty list is a choice too. */
  reviews: z.array(z.string(), choiceOf('review')),
  /** The way of working that whoever makes it follows: `explainer` is `extensions/workflow-explainer`. No picture depends on it. */
  workflow: NameSchema.optional(),
  /** Packs it uses besides its profile, for what they add. */
  packs: z.array(z.string(), choiceOf('pack')),
  /** Where this film departs from its profile. Those for another profile than the one in use are left alone. */
  overrides: z.array(OverrideSchema).optional(),
  /** What only this film could want. */
  adds: FilmAdditionsSchema.optional(),
  note: z.string().optional(),
})

/** The choices in `project.json`, by name. */
export type ProjectChoices = z.infer<typeof ProjectSchema>

/**
 * What `project.json` says of a finished project: what it was and what made it, so that it is understood after the
 * engine that made it is gone. Nothing is made from it again, so it chooses nothing.
 */
export const FinishedSchema = z.strictObject({
  id: NameSchema,
  summary: z.string().min(1),
  /** Names that belong only to this film. Shared code may not use them. */
  keywords: z.array(z.string()),
  status: z.literal('finished'),
  /** What made it, which may no longer be in the repository. */
  madeWith: z.strictObject({
    engine: z.string().min(1),
    /** A Git tag that holds that engine as it was. */
    tag: z.string().min(1),
    /** Where a copy that runs by itself is kept, from the repository's own folder. */
    archive: z.string().min(1),
  }),
  /** What it delivered: each file, from the repository's own folder, and how it was declared, in the project. */
  films: z
    .array(
      z.strictObject({
        id: NameSchema,
        title: z.string().min(1),
        file: z.string().min(1),
        declared: z.string().min(1),
      }),
    )
    .min(1),
  /** What else it keeps, by what each is, such as its words. Files of the project. */
  kept: z.record(NameSchema, z.string().min(1)),
  /**
   * The checksum of every file it declares or keeps. They are not among its protected files, which may never be
   * edited, so this list guards them instead, as the protected list's own checksum guards it.
   */
  sha256: z.record(z.string().min(1), z.string().regex(/^[0-9a-f]{64}$/)),
  note: z.string().optional(),
})

export type Finished = z.infer<typeof FinishedSchema>

/** A renderer, by the name that the film and its layers give it. */
export interface ChosenRenderer {
  readonly name: string
  readonly part: Renderer
}

/** Somebody's work that a film is made with. */
export interface UsedPackage {
  readonly name: string
  readonly version: string
  /** Absolute. */
  readonly folder: string
  /** How the film came to it, such as `the profile's pack`. */
  readonly because: string
}

/** The same project with every name looked up and loaded. Nothing is inherited, so everything is here. */
export interface Project {
  readonly id: string
  /** With this film's overrides. */
  readonly profile: Profile
  readonly profileFolder: string
  readonly format: Format
  readonly language: string
  readonly renderers: readonly ChosenRenderer[]
  readonly compositor: Compositor
  readonly narrator: Narrator | null
  /** Everyone whose resources it may use: itself, its profile, and the packs of both. */
  readonly owners: readonly ResourceOwner[]
  /** All that it is made with, the engine too. */
  readonly packages: readonly UsedPackage[]
  /** What it may ask for by meaning, such as `staging/tabletop`. */
  readonly meanings: Readonly<Record<string, Meaning>>
  /** Names that mean the same in any look, by the kind of name, such as `Light`. Only editors read it. */
  readonly vocabulary: Readonly<Record<string, readonly string[]>>
  readonly reviews: readonly Review[]
  readonly library: Library
  /** Files that play sources in the chosen compositor, by the name of the player. */
  readonly players: Readonly<Record<string, string>>
  /** Worth telling whoever opens it. */
  readonly notes: readonly string[]
}
