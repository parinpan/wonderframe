import { EPISODE_FORMAT, type Beat } from '@wonderframe/core'
import { motion } from '@wonderframe/style'
import { ease } from './ease'

export interface ClipState {
  readonly clip: string
  readonly seconds: number
  readonly weight: number
}

/** Turns a list of beats into the blend of clips that plays on any given frame. */
export class Performance {
  private readonly beats: readonly { readonly clip: string; readonly startFrame: number }[]

  constructor(beats: readonly Beat[], cueFrames: Readonly<Record<string, number>>) {
    this.beats = beats
      .map(({ clip, at }) => {
        const startFrame = at === 'start' ? 0 : cueFrames[at]
        if (startFrame === undefined) throw new Error(`performance waits for unknown cue "${at}"`)
        return { clip, startFrame }
      })
      .toSorted((a, b) => a.startFrame - b.startFrame)
  }

  at(frame: number): ClipState[] {
    const blendFrames = motion.clipBlendSeconds * EPISODE_FORMAT.fps
    let remaining = 1
    const states: ClipState[] = []
    for (const beat of this.beats.toReversed()) {
      if (beat.startFrame > frame || remaining <= 0) continue
      const isFirst = beat === this.beats[0]
      const entered = isFirst ? 1 : ease(frame, beat.startFrame, beat.startFrame + blendFrames)
      states.push({
        clip: beat.clip,
        seconds: (frame - beat.startFrame) / EPISODE_FORMAT.fps,
        weight: remaining * entered,
      })
      remaining *= 1 - entered
    }
    return states
  }
}
