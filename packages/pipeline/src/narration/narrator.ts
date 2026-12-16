import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { NarrationScript, type NarrationTrack, type SceneSpeechData } from '@wonderframe/core'
import type { EpisodeFolder } from '../workspace'
import type { NarrationProvider, SpeechRequest } from './provider'

/** Records an episode scene by scene, reusing every take whose request is unchanged. */
export class Narrator {
  constructor(private readonly provider: NarrationProvider) {}

  async record(folder: EpisodeFolder, signal: AbortSignal): Promise<{ recorded: string[]; reused: string[] }> {
    const { scenes } = await folder.episode()
    const previous = await folder.narration()
    const texts = scenes.map((scene) => new NarrationScript(scene.narration).spokenText)
    const track: NarrationTrack = { provider: this.provider.name, scenes: {} }
    const [recorded, reused]: [string[], string[]] = [[], []]

    for (const [index, scene] of scenes.entries()) {
      const request: SpeechRequest = {
        text: texts[index] ?? '',
        previousText: texts[index - 1] ?? '',
        nextText: texts[index + 1] ?? '',
      }
      const requestHash = this.hash(request)
      const existing = previous?.scenes[scene.id]
      if (existing?.requestHash === requestHash) {
        track.scenes[scene.id] = existing
        reused.push(scene.id)
        continue
      }
      track.scenes[scene.id] = await this.take(folder, scene.id, request, requestHash, signal)
      recorded.push(scene.id)
      // Saved after every take, so a later failure never wastes a paid one.
      await this.save(folder, { ...track, scenes: { ...previous?.scenes, ...track.scenes } })
    }
    await this.save(folder, track)
    return { recorded, reused }
  }

  private async take(
    folder: EpisodeFolder,
    sceneId: string,
    request: SpeechRequest,
    requestHash: string,
    signal: AbortSignal,
  ): Promise<SceneSpeechData> {
    const spoken = await this.provider.speak(request, signal)
    const audioFile = spoken.mp3 && `narration/${sceneId}.mp3`
    if (spoken.mp3 && audioFile) {
      const path = join(folder.path, audioFile)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, spoken.mp3)
    }
    return {
      text: request.text,
      requestHash,
      audioFile,
      durationSeconds: spoken.characterEndSeconds.at(-1) ?? 0,
      characterStartSeconds: [...spoken.characterStartSeconds],
      characterEndSeconds: [...spoken.characterEndSeconds],
    }
  }

  private save(folder: EpisodeFolder, track: NarrationTrack): Promise<void> {
    return writeFile(folder.narrationFile, `${JSON.stringify(track)}\n`)
  }

  private hash(request: SpeechRequest): string {
    return createHash('sha256')
      .update(JSON.stringify([this.provider.name, this.provider.fingerprint, request]))
      .digest('hex')
  }
}
