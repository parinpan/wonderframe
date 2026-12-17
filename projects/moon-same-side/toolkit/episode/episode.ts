export const EPISODE_FORMAT = { width: 1920, height: 1080, fps: 30 } as const

/** A character clip that begins on a narration cue, or as the scene opens. */
export interface Beat<Clip extends string = string> {
  readonly clip: Clip
  readonly at: 'start' | (string & {})
}

export interface SceneDefinition {
  readonly id: string
  readonly template: string
  readonly props: object
  /** Spoken text. `{cue}` marks the word that follows it. */
  readonly narration: string
  readonly performance?: readonly Beat[]
  /** Silence before the voice starts. */
  readonly leadInSeconds: number
  /** Silence kept after the voice ends, before any spare time is shared out. */
  readonly tailSeconds: number
  /** This scene's share of the episode's spare time. Defaults to 1. */
  readonly holdWeight?: number
  /** How the scene opens. `cut` suits shots that continue one another. */
  readonly opening: 'fade' | 'cut'
}

export interface EpisodeDefinition<Scene extends SceneDefinition = SceneDefinition> {
  readonly id: string
  readonly title: string
  readonly durationSeconds: number
  readonly scenes: readonly Scene[]
}
