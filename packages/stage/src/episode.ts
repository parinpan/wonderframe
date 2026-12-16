import type { Beat, EpisodeDefinition, SceneDefinition } from '@wonderframe/core'
import type { ClipOf } from '@wonderframe/assets'
import type { TemplateId, TemplateProps } from './templates/props'

/*
 * Episode files import this module, and so does the Node pipeline.
 * Keep it free of React and Three.js.
 */

type SceneOf<Id extends TemplateId> = Omit<SceneDefinition, 'template' | 'props' | 'performance'> & {
  readonly template: Id
  readonly props: TemplateProps[Id]
} & (TemplateProps[Id] extends { readonly character: infer Character extends 'pip' }
    ? { readonly performance: readonly Beat<ClipOf<Character>>[] }
    : { readonly performance?: never })

export type StageScene = { [Id in TemplateId]: SceneOf<Id> }[TemplateId]
export type StageEpisode = EpisodeDefinition<StageScene>

/** Cues each template animates to. `wf check` requires every one to be marked. */
export const templateCues = {
  'surface-view': ['reveal'],
  orbit: ['depart'],
  'true-scale': ['term'],
} as const satisfies Record<TemplateId, readonly string[]>

export function defineEpisode(episode: StageEpisode): StageEpisode {
  return episode
}
