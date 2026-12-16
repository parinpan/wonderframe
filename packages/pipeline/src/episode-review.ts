import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { isAssetId } from '@wonderframe/assets'
import { EpisodeTimeline, NarrationScript } from '@wonderframe/core'
import { templateCues } from '@wonderframe/stage/episode'
import type { AssetWorkshop } from './asset-workshop'
import type { EpisodeFolder } from './workspace'

export interface ReviewReport {
  readonly problems: readonly string[]
  readonly notes: readonly string[]
}

/** Everything that can be proved about an episode without rendering it. */
export class EpisodeReview {
  constructor(private readonly workshop: AssetWorkshop) {}

  async examine(folder: EpisodeFolder): Promise<ReviewReport> {
    const problems: string[] = []
    const notes: string[] = []
    const episode = await folder.episode()
    const { facts, simplifications } = await folder.facts()

    if (episode.id !== folder.id) problems.push(`episode in ${folder.id}/ calls itself "${episode.id}"`)

    const sceneIds = new Set<string>(episode.scenes.map((scene) => scene.id))
    if (sceneIds.size !== episode.scenes.length) problems.push('two scenes share an id')
    const supported = new Set(facts.flatMap((fact) => fact.scenes))
    problems.push(...[...sceneIds.difference(supported)].map((id) => `scene "${id}" has no sourced fact`))
    problems.push(...[...supported.difference(sceneIds)].map((id) => `facts mention unknown scene "${id}"`))

    for (const scene of episode.scenes) {
      const marked = new Set(new NarrationScript(scene.narration).cues.map((cue) => cue.name))
      const awaited = [
        ...templateCues[scene.template],
        ...(scene.performance ?? []).map((beat) => beat.at).filter((at) => at !== 'start'),
      ]
      const missing = new Set(awaited.filter((cue) => !marked.has(cue)))
      problems.push(...[...missing].map((cue) => `scene "${scene.id}" never marks the {${cue}} cue`))
    }

    const usedAssets = new Set(episode.scenes.flatMap((scene) => Object.values(scene.props)).filter(isAssetId))
    for (const id of usedAssets) problems.push(...(await this.workshop.inspect(id)).problems)

    const track = await folder.narration()
    if (!track) return { problems: [...problems, 'no narration yet; run wf narrate'], notes }
    try {
      const timeline = new EpisodeTimeline(episode, track)
      notes.push(`${timeline.durationInFrames} frames, ${timeline.spareSeconds.toFixed(2)}s to spare`)
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error))
    }
    for (const { audioFile } of Object.values(track.scenes)) {
      if (audioFile && !(await exists(join(folder.path, audioFile)))) problems.push(`missing audio ${audioFile}`)
    }
    if (track.provider === 'estimate') notes.push('narration timing is estimated; there is no voice yet')
    notes.push(`${facts.length} sourced facts, ${simplifications.length} declared simplifications`)
    return { problems, notes }
  }
}

function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  )
}
