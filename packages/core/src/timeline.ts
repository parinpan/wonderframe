import { EPISODE_FORMAT, type EpisodeDefinition } from './episode'
import { NarrationScript } from './narration-script'
import { SceneSpeech, type NarrationTrack } from './narration-track'

export interface SceneTiming {
  readonly sceneId: string
  readonly startFrame: number
  readonly durationInFrames: number
  /** Relative to the scene, like every other frame number a scene sees. */
  readonly speechStartFrame: number
  readonly cueFrames: Readonly<Record<string, number>>
  readonly speech: SceneSpeech
}

/**
 * Fits an episode's speech into its fixed length. Scenes last as long as their
 * narration needs; spare time is shared by hold weight; an overrun is an error.
 */
export class EpisodeTimeline {
  readonly durationInFrames: number
  readonly spareSeconds: number
  readonly scenes: readonly SceneTiming[]

  constructor(episode: EpisodeDefinition, track: NarrationTrack) {
    const { fps } = EPISODE_FORMAT
    const drafts = episode.scenes.map((scene) => {
      const script = new NarrationScript(scene.narration)
      const data = track.scenes[scene.id]
      if (!data) throw new Error(`scene "${scene.id}" has no narration; run wf narrate`)
      if (data.text !== script.spokenText) {
        throw new Error(`narration for scene "${scene.id}" is out of date; run wf narrate`)
      }
      const speech = new SceneSpeech(data)
      const neededSeconds = scene.leadInSeconds + speech.durationSeconds + scene.tailSeconds
      return { scene, script, speech, neededSeconds, holdWeight: scene.holdWeight ?? 1 }
    })

    const neededSeconds = drafts.reduce((sum, draft) => sum + draft.neededSeconds, 0)
    this.spareSeconds = episode.durationSeconds - neededSeconds
    if (this.spareSeconds < 0) {
      throw new Error(
        `narration overruns the ${episode.durationSeconds}s episode by ${(-this.spareSeconds).toFixed(2)}s`,
      )
    }

    this.durationInFrames = Math.round(episode.durationSeconds * fps)
    const totalWeight = drafts.reduce((sum, draft) => sum + draft.holdWeight, 0)
    let elapsedSeconds = 0
    this.scenes = drafts.map(({ scene, script, speech, neededSeconds, holdWeight }) => {
      const startFrame = Math.round(elapsedSeconds * fps)
      elapsedSeconds += neededSeconds + (this.spareSeconds * holdWeight) / totalWeight
      const toSceneFrame = (speechSeconds: number) =>
        Math.round((scene.leadInSeconds + speechSeconds) * fps)
      return {
        sceneId: scene.id,
        startFrame,
        durationInFrames: Math.round(elapsedSeconds * fps) - startFrame,
        speechStartFrame: toSceneFrame(0),
        cueFrames: Object.fromEntries(
          script.cues.map((cue) => [cue.name, toSceneFrame(speech.secondsAt(cue.characterIndex))]),
        ),
        speech,
      }
    })
  }
}
