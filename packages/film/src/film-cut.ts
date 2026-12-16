import { SceneSpeech, type NarrationTrack } from '@wonderframe/core'
import { verticalFrame } from '@wonderframe/style'

export interface ShotNote {
  readonly text: string
  readonly edge: 'under-caption' | 'bottom'
}

export interface FilmShot {
  readonly id: string
  /** The performance that renders this shot: `<module>.<name>` in packages/film/blender/shots. */
  readonly blender: string
  readonly durationInFrames: number
  /** A narration scene that starts inside this shot. It may play on over later shots. */
  readonly voice?: { readonly sceneId: string; readonly startFrame: number }
  /** Cue name to the spoken word it lands on. The word must be heard once in the running scene. */
  readonly cues: Readonly<Record<string, string>>
  /** One spoken word worth colouring in the captions. */
  readonly emphasis?: readonly string[]
  /** Small print: what this picture bends, at whichever edge of the safe area is clear. */
  readonly note?: ShotNote
}

export interface FilmDefinition {
  readonly id: string
  readonly episodeId: string
  readonly shots: readonly FilmShot[]
}

export interface PlannedShot {
  readonly id: string
  readonly blender: string
  readonly durationInFrames: number
  /** Relative to the shot. */
  readonly cues: Readonly<Record<string, number>>
}

export interface PlacedShot extends PlannedShot {
  readonly startFrame: number
  readonly note: ShotNote | undefined
}

export interface PlacedVoice {
  readonly speech: SceneSpeech
  readonly startFrame: number
}

export type PlateQuality = 'draft' | 'final'

/**
 * A film laid out on its frames. The voice is the clock: Blender receives these
 * numbers and never invents its own.
 */
export class FilmCut {
  readonly shots: readonly PlacedShot[]
  readonly voices: readonly PlacedVoice[]
  readonly durationInFrames: number

  constructor(
    readonly definition: FilmDefinition,
    track: NarrationTrack,
  ) {
    const shots: PlacedShot[] = []
    const voices: PlacedVoice[] = []
    let startFrame = 0
    for (const shot of definition.shots) {
      if (shot.voice) {
        const data = track.scenes[shot.voice.sceneId]
        if (!data) throw new Error(`shot "${shot.id}" speaks "${shot.voice.sceneId}", which has no narration`)
        voices.push({ speech: new SceneSpeech(data), startFrame: startFrame + shot.voice.startFrame })
      }
      const voice = voices.at(-1)
      const { id, blender, durationInFrames, note } = shot
      const cues = Object.fromEntries(
        Object.entries(shot.cues).map(([name, word]) => [name, cueFrame(shot, word, voice) - startFrame]),
      )
      for (const [name, frame] of Object.entries(cues)) {
        if (frame < 0 || frame >= durationInFrames) throw new Error(`cue "${name}" falls outside shot "${id}"`)
      }
      shots.push({ id, blender, durationInFrames, cues, startFrame, note })
      startFrame += durationInFrames
    }
    const lastVoice = voices.at(-1)
    if (lastVoice && lastVoice.startFrame + lastVoice.speech.durationSeconds * verticalFrame.fps > startFrame) {
      throw new Error(`film "${definition.id}" ends before its narration does`)
    }
    this.shots = shots
    this.voices = voices
    this.durationInFrames = startFrame
  }

  /** What Blender needs, and nothing else. */
  plan(): { readonly shots: readonly PlannedShot[] } {
    return {
      shots: this.shots.map(({ id, blender, durationInFrames, cues }) => ({ id, blender, durationInFrames, cues })),
    }
  }

  /** Relative to the episodes folder, which Remotion serves. */
  plateFolder(shotId: string, quality: PlateQuality): string {
    return `${this.definition.episodeId}/plates/${this.definition.id}/${quality}/${shotId}`
  }

  static plateName(frame: number): string {
    return `${String(frame).padStart(4, '0')}.png`
  }
}

function cueFrame(shot: FilmShot, word: string, voice: PlacedVoice | undefined): number {
  const bare = (text: string) => text.replace(/[^\p{L}\p{N}-]/gu, '').toLowerCase()
  const matches = voice?.speech.words().filter(({ text }) => bare(text) === bare(word)) ?? []
  const [match] = matches
  if (!voice || !match || matches.length > 1) {
    throw new Error(`shot "${shot.id}" cues on "${word}", which must be spoken exactly once; found ${matches.length}`)
  }
  return Math.round(voice.startFrame + match.startSeconds * verticalFrame.fps)
}
