import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { FilmCut, PlannedShot, PlateQuality } from '@wonderframe/film/cut'
import { CreativeLibrary } from '@wonderframe/film/library'
import { run } from './run'
import { workspace } from './workspace'

const FINGERPRINT_FILE = 'fingerprint.txt'

/**
 * Runs Blender's side of a film. Plates are kept until the shot, its cues or any
 * Blender source changes; an interrupted render resumes where it stopped.
 */
export class PlateWorkshop {
  private readonly sources = join(workspace.film, 'blender')
  private readonly catalogue = join(workspace.film, 'library.json')

  constructor(private readonly blenderPath: string) {}

  async render(cut: FilmCut, quality: PlateQuality): Promise<void> {
    const filmFolder = join(workspace.episodes, cut.definition.episodeId, 'plates', cut.definition.id)
    await mkdir(filmFolder, { recursive: true })
    const planFile = join(filmFolder, 'plan.json')
    await writeFile(planFile, JSON.stringify(cut.plan(), null, 2))
    const sourceHash = await this.hashSources()
    for (const shot of cut.plan().shots) {
      const folder = join(workspace.episodes, cut.plateFolder(shot.id, quality))
      await this.discardStale(folder, fingerprint(shot, sourceHash))
      await this.blender(['shots.plates', planFile, shot.id, folder, quality])
    }
  }

  async refreshLibrary(): Promise<void> {
    await this.blender(['shots.catalogue', this.catalogue])
  }

  async library(): Promise<CreativeLibrary> {
    return CreativeLibrary.parse(JSON.parse(await readFile(this.catalogue, 'utf8')))
  }

  private async discardStale(folder: string, current: string): Promise<void> {
    const file = join(folder, FINGERPRINT_FILE)
    const previous = await readFile(file, 'utf8').catch(() => null)
    if (previous === current) return
    await rm(folder, { recursive: true, force: true })
    await mkdir(folder, { recursive: true })
    await writeFile(file, current)
  }

  private async hashSources(): Promise<string> {
    const files = (await readdir(this.sources, { recursive: true })).filter((name) => name.endsWith('.py')).sort()
    const hash = createHash('sha256')
    for (const name of files) hash.update(name).update(await readFile(join(this.sources, name)))
    return hash.digest('hex')
  }

  private blender(args: readonly string[]): Promise<void> {
    const entry = [
      '--background',
      '--factory-startup',
      '--quiet',
      '--python-exit-code',
      '1',
      '--python',
      'run.py',
      '--',
    ]
    return run(this.blenderPath, [...entry, ...args], this.sources)
  }
}

function fingerprint(shot: PlannedShot, sourceHash: string): string {
  return createHash('sha256').update(JSON.stringify(shot)).update(sourceHash).digest('hex')
}
