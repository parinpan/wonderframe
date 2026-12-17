import { access, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NarrationScript } from '@wonderframe/core'
import { FactSheetSchema } from '@wonderframe/review-facts'
import { describe, expect, it } from 'vitest'
import { EpisodeTimeline } from '#episode'
import { moonSameSide } from '#project'
import { templateCues } from '#stage/episode'

const project = join(import.meta.dirname, '..')
const { episode, track } = moonSameSide

describe('the finished episode', () => {
  it('rests every scene on a sourced fact', async () => {
    const { facts } = FactSheetSchema.parse(JSON.parse(await readFile(join(project, 'facts.json'), 'utf8')))
    const supported = new Set(facts.flatMap(({ scenes }) => scenes))
    expect([...supported].sort()).toEqual(episode.scenes.map(({ id }) => id).sort())
  })

  it('marks every cue its pictures wait for', () => {
    for (const { id, narration, template, performance = [] } of episode.scenes) {
      const marked = new NarrationScript(narration).cues.map(({ name }) => name)
      const awaited = [...templateCues[template], ...performance.map(({ at }) => at).filter((at) => at !== 'start')]
      expect(marked, id).toEqual(expect.arrayContaining(awaited))
    }
  })

  it('fits its recorded voice, and has every take', async () => {
    expect(new EpisodeTimeline(episode, track).spareSeconds).toBeGreaterThanOrEqual(0)
    for (const { audioFile } of Object.values(track.scenes)) {
      if (audioFile) await access(join(project, audioFile))
    }
  })
})
