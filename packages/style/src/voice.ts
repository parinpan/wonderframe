/** Brings recordings to about -14 LUFS, the usual level for web video. */
export const narrationVolume = 0.78

/** Calm and curious. Short sentences; one idea each; no hype. */
export const narratorVoice = {
  modelId: 'eleven_multilingual_v2',
  seed: 271828,
  settings: { stability: 0.5, similarity_boost: 0.75, style: 0.1, use_speaker_boost: true, speed: 1.1 },
} as const
