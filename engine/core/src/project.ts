import type { AssetPack, Compositor, Narrator, Renderer, Review } from './extensions'
import type { Format } from './format'
import type { Profile } from './profile'

/** One independent production, and every choice it makes. Nothing is inherited, so everything is stated. */
export interface Project {
  readonly id: string
  readonly profile: Profile
  readonly format: Format
  /** Which file in `words/` to speak and write. */
  readonly language: string
  readonly renderer: Renderer
  readonly compositor: Compositor
  /** `null` for a project that will never record a voice. */
  readonly narrator: Narrator | null
  readonly assets: readonly AssetPack[]
  /** Standards this project must meet. An empty list is a choice too. */
  readonly reviews: readonly Review[]
}

export function defineProject(project: Project): Project {
  return project
}

const CHOICES = ['profile', 'format', 'language', 'renderer', 'compositor', 'narrator', 'assets', 'reviews'] as const

/** Plain words for a choice nobody made, for projects written without a type checker looking. */
export function missingChoices(project: Partial<Project>): string[] {
  return CHOICES.filter((choice) => project[choice] === undefined).map(
    (choice) => `it does not choose a ${choice.replace(/s$/, '')}`,
  )
}
