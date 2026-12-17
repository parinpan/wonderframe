export interface Cue {
  readonly name: string
  /** Index into the spoken text of the first character after the marker. */
  readonly characterIndex: number
}

const CUE_MARKER = /\{([a-z][a-z0-9-]*)\}/g

/** Narration as written, split into what is spoken and where the cues fall. */
export class NarrationScript {
  readonly spokenText: string
  readonly cues: readonly Cue[]

  constructor(markedText: string) {
    const cues: Cue[] = []
    let spoken = ''
    let consumed = 0
    for (const marker of markedText.matchAll(CUE_MARKER)) {
      spoken += markedText.slice(consumed, marker.index)
      consumed = marker.index + marker[0].length
      const name = marker[1] ?? ''
      if (cues.some((cue) => cue.name === name)) throw new Error(`cue "${name}" is marked twice`)
      cues.push({ name, characterIndex: spoken.length })
    }
    spoken += markedText.slice(consumed)
    if (/[{}]/.test(spoken)) throw new Error(`malformed cue marker in narration: ${markedText}`)
    if (cues.some((cue) => cue.characterIndex >= spoken.length)) {
      throw new Error(`a cue must come before a spoken word: ${markedText}`)
    }
    this.spokenText = spoken
    this.cues = cues
  }
}
