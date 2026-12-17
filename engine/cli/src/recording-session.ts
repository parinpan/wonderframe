import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { NarrationTrack, NarratorSession, SceneSpeechData, SpeechRequest } from '@wonderframe/core'
import type { ProjectFolder, SpokenLine } from './project-folder'

interface PlannedTake {
  readonly key: string
  readonly request: SpeechRequest
  readonly requestHash: string
  /** The take already made for exactly this request. */
  readonly existing: SceneSpeechData | undefined
}

/** Records a project line by line, reusing every take whose request is unchanged. */
export class RecordingSession {
  constructor(
    private readonly folder: ProjectFolder,
    private readonly narrator: NarratorSession,
    private readonly lines: readonly SpokenLine[],
  ) {}

  /** The lines that would have to be spoken, and perhaps paid for. */
  async missing(): Promise<string[]> {
    return (await this.plan()).filter(({ existing }) => !existing).map(({ key }) => key)
  }

  async record(signal: AbortSignal): Promise<{ recorded: string[]; reused: string[] }> {
    const previous = await this.folder.narration()
    const track: NarrationTrack = { provider: this.narrator.id, scenes: {} }
    const [recorded, reused]: [string[], string[]] = [[], []]
    for (const take of await this.plan()) {
      if (take.existing) {
        track.scenes[take.key] = take.existing
        reused.push(take.key)
        continue
      }
      track.scenes[take.key] = await this.speak(take, signal)
      recorded.push(take.key)
      // Saved after every take, so a later failure never wastes a paid one.
      await this.folder.saveNarration({ ...track, scenes: { ...previous?.scenes, ...track.scenes } })
    }
    await this.folder.saveNarration(track)
    return { recorded, reused }
  }

  private async plan(): Promise<PlannedTake[]> {
    const previous = await this.folder.narration()
    return this.lines.map(({ key, text }, index) => {
      const request: SpeechRequest = {
        text,
        previousText: this.lines[index - 1]?.text ?? '',
        nextText: this.lines[index + 1]?.text ?? '',
      }
      const requestHash = this.hash(request)
      const take = previous?.scenes[key]
      return { key, request, requestHash, existing: take?.requestHash === requestHash ? take : undefined }
    })
  }

  private async speak({ key, request, requestHash }: PlannedTake, signal: AbortSignal): Promise<SceneSpeechData> {
    const { audio, fileType, characterStartSeconds, characterEndSeconds } = await this.narrator.speak(request, signal)
    const audioFile = `narration/${key}.${fileType}`
    const path = join(this.folder.path, audioFile)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, audio)
    return {
      text: request.text,
      requestHash,
      audioFile,
      durationSeconds: characterEndSeconds.at(-1) ?? 0,
      characterStartSeconds: [...characterStartSeconds],
      characterEndSeconds: [...characterEndSeconds],
    }
  }

  private hash(request: SpeechRequest): string {
    const { id, fingerprint } = this.narrator
    return createHash('sha256')
      .update(JSON.stringify([id, fingerprint, request]))
      .digest('hex')
  }
}
