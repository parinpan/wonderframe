export interface SpeechRequest {
  readonly text: string
  /** Neighbouring narration, so separately generated scenes sound like one read. */
  readonly previousText: string
  readonly nextText: string
}

export interface SpokenAudio {
  /** Null when the provider only estimates timing. */
  readonly mp3: Uint8Array | null
  readonly characterStartSeconds: readonly number[]
  readonly characterEndSeconds: readonly number[]
}

export interface NarrationProvider {
  readonly name: 'elevenlabs' | 'estimate'
  /** Everything besides the request that changes the result, for cache keys. */
  readonly fingerprint: string
  speak(request: SpeechRequest, signal: AbortSignal): Promise<SpokenAudio>
}
