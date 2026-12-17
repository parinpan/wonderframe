import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Resource, ScenePlan } from '@wonderframe/core'
import { Catalogue } from '@wonderframe/core'
import { BlenderRenderer } from '@wonderframe/renderer-blender'
import { ROOT } from '../../repository'
import { type Picture, readPicture } from './picture'

export const BLENDER = process.env.BLENDER_PATH || '/Applications/Blender.app/Contents/MacOS/Blender'

const RENDERER = join(ROOT, 'extensions/renderer-blender/blender')
const PARTS = join(ROOT, 'test/proofs/parts')
const version = '1.0.0'

/** An invented shot with everything that has ever depended on order: fur, motion blur and a moving camera. */
export const FURRY_SHOT: ScenePlan = {
  id: 'hop',
  fps: 30,
  durationInFrames: 24,
  size: { width: 540, height: 960 },
  pictureArea: { left: 40, top: 200, width: 460, height: 560 },
  set: { id: 'set.table', version, module: 'fuzzy.table', options: {} },
  cast: { ball: { id: 'thing.ball', version, module: 'fuzzy.ball', options: {} } },
  stageFor: 'ball.whole',
  drivers: {
    ball: {
      spin: { start: 0, moves: [{ frame: 2, length: 14, from: 0, to: 1, ease: 'cruise' }] },
      hop: { start: 0, moves: [{ frame: 6, length: 9, from: 0, to: 1, ease: 'snap' }] },
    },
  },
  camera: [
    { frame: 0, length: 0, on: 'ball.whole', framing: 'near' },
    { frame: 8, length: 12, on: 'ball.whole', framing: 'far' },
  ],
  attention: [{ frame: 0, length: 0, on: 'ball.whole' }],
  watch: ['ball.whole'],
}

/** The real renderer, on a copy of its sources that a test may damage, with a cache of its own. */
export class FurryStudio {
  private constructor(private readonly folder: string) {}

  static async open(): Promise<FurryStudio> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-furry-'))
    await cp(RENDERER, join(folder, 'renderer'), { recursive: true })
    await cp(PARTS, join(folder, 'parts'), { recursive: true })
    return new FurryStudio(folder)
  }

  /** Draws these frames, in this order, in one new process, and reads them back by number. */
  async draw(cache: string, frames: readonly number[]): Promise<Map<number, Picture>> {
    const plates = await this.renderer(cache).plates(FURRY_SHOT, new Catalogue([] as Resource[]), 'final', frames)
    const pictures = frames.map(
      async (frame) => [frame, await readPicture(join(plates, `${String(frame).padStart(4, '0')}.png`))] as const,
    )
    return new Map(await Promise.all(pictures))
  }

  /** Plants a mistake in the copied sources. */
  async sabotage(file: string, from: string, to: string): Promise<void> {
    const path = join(this.folder, file)
    const text = await readFile(path, 'utf8')
    if (!text.includes(from)) throw new Error(`${file} no longer contains "${from}"`)
    await writeFile(path, text.replace(from, to))
  }

  close(): Promise<void> {
    return rm(this.folder, { recursive: true })
  }

  private renderer(cache: string): BlenderRenderer {
    const parts = join(this.folder, 'parts')
    return new BlenderRenderer({
      blenderPath: BLENDER,
      root: this.folder,
      enginePath: join(this.folder, 'renderer'),
      assets: [{ id: 'fuzzy', path: parts }],
      look: { path: join(parts, 'blender'), package: 'daylight' },
      cacheFolder: join(this.folder, 'caches', cache),
    })
  }
}
