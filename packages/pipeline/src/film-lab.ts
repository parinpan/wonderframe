import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { EpisodeTimeline, EPISODE_FORMAT } from '@wonderframe/core'
import type { FilmDefinition, PlateQuality } from '@wonderframe/film/cut'
import { run } from './run'
import { workspace, type EpisodeFolder } from './workspace'

/** Renders through the Remotion CLI, whose settings live in studio/remotion.config.ts. */
export class FilmLab {
  async video(folder: EpisodeFolder): Promise<string> {
    const output = join(workspace.output, `${folder.id}.mp4`)
    await this.remotion(['render', folder.id, output])
    return output
  }

  async film(film: FilmDefinition, quality: PlateQuality): Promise<string> {
    const name = `${film.episodeId}-${film.id}`
    const output = join(workspace.output, quality === 'final' ? `${name}.mp4` : `${name}-draft.mp4`)
    await this.remotion(['render', name, output, `--props=${JSON.stringify({ quality })}`, '--log=warn'])
    return output
  }

  /** One still shortly after every cue, plus the settled end of each scene. */
  async stills(folder: EpisodeFolder, only?: readonly number[]): Promise<string> {
    const output = join(workspace.output, 'stills', folder.id)
    await mkdir(output, { recursive: true })
    for (const frame of only ?? (await this.reviewFrames(folder))) {
      const file = join(output, `${String(frame).padStart(5, '0')}.png`)
      await this.remotion(['still', folder.id, file, `--frame=${frame}`, '--log=error'])
    }
    return output
  }

  private async reviewFrames(folder: EpisodeFolder): Promise<number[]> {
    const track = await folder.narration()
    if (!track) throw new Error('no narration yet; run wf narrate')
    const settle = EPISODE_FORMAT.fps / 2
    const { scenes } = new EpisodeTimeline(await folder.episode(), track)
    const frames = scenes.flatMap(({ startFrame, durationInFrames, cueFrames }) => {
      const last = startFrame + durationInFrames - 1
      return [...Object.values(cueFrames).map((cue) => Math.min(startFrame + cue + settle, last)), last]
    })
    return [...new Set(frames)].sort((a, b) => a - b)
  }

  private remotion(args: readonly string[]): Promise<void> {
    return run('npx', ['remotion', ...args], workspace.studio)
  }
}
