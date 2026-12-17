import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Catalogue, plateName, type Resource } from '@wonderframe/core'
import { BlenderLook, BlenderLookSchema, BlenderRenderer } from '@wonderframe/renderer-blender'
import { STAGE, type StagePlan } from '@wonderframe/standard'
import { ROOT } from '../../repository'
import daylight from '../parts/profiles/daylight/profile.json'
import { likeness, type Picture, readPicture } from './picture'

export const BLENDER = process.env.BLENDER_PATH || '/Applications/Blender.app/Contents/MacOS/Blender'

const RENDERER = join(ROOT, 'extensions/renderer-blender/blender')
const PARTS = join(ROOT, 'test/proofs/parts')
const version = '1.0.0'
const { near, far } = daylight.layers.stage.framings

const DRAWN = BlenderLookSchema.parse(daylight.extensions['renderer-blender'])
const FRAMES = 24
const FIRST_KEY = -1

/** A value for every keyed frame of a movement that begins on one frame and takes a while. */
function moving(start: number, length: number): number[] {
  return Array.from({ length: FRAMES + 3 }, (_, index) => {
    const share = Math.max(0, Math.min(1, (FIRST_KEY + index - start) / length))
    return share * share * (3 - 2 * share)
  })
}

/** An invented shot with everything that has ever depended on order: fur, motion blur and a moving camera. */
export const FURRY_SHOT: StagePlan = {
  id: 'hop',
  name: 'stage',
  fps: 30,
  durationInFrames: FRAMES,
  size: { width: 540, height: 960 },
  pictureArea: { left: 40, top: 200, width: 460, height: 560 },
  set: { id: 'set.table', version, module: 'fuzzy.table', options: {}, surfaces: ['table-top'] },
  cast: { ball: { id: 'thing.ball', version, module: 'fuzzy.ball', options: {}, surfaces: ['soft-coat'] } },
  light: 'interior',
  lightFor: 'ball.whole',
  guide: null,
  creep: daylight.layers.stage.creeps.slow,
  firstKey: FIRST_KEY,
  controls: { ball: { spin: moving(2, 14), hop: moving(6, 9) } },
  around: {},
  camera: [
    { frame: 0, length: 1, on: 'ball.whole', framing: near, progress: moving(0, 1) },
    { frame: 8, length: 12, on: 'ball.whole', framing: far, progress: moving(8, 12) },
  ],
  attention: [{ frame: 0, length: 1, on: 'ball.whole', progress: moving(0, 1) }],
  elapsed: moving(FIRST_KEY, FRAMES + 2),
  watch: ['ball.whole'],
}

/** The worst match over every frame, in decibels. */
export function worst(expected: ReadonlyMap<number, Picture>, drawn: ReadonlyMap<number, Picture>): number {
  return Math.min(
    ...[...expected].map(([frame, picture]) => {
      const other = drawn.get(frame)
      return other ? likeness(picture, other) : 0
    }),
  )
}

/** GPU renders never repeat exactly. Two runs of one command differ by about this much. */
export const SAME_DB = 60

/** The real renderer, on a copy of its sources that a test may damage, with a cache of its own. */
export class FurryStudio {
  private constructor(readonly folder: string) {}

  /** A studio that another process opened. */
  static at(folder: string): FurryStudio {
    return new FurryStudio(folder)
  }

  static async open(): Promise<FurryStudio> {
    const folder = await mkdtemp(join(tmpdir(), 'wonderframe-furry-'))
    await cp(RENDERER, join(folder, 'renderer'), { recursive: true })
    await cp(PARTS, join(folder, 'parts'), { recursive: true })
    return new FurryStudio(folder)
  }

  /** Draws these frames, in this order, in one new Blender, and reads them back by number. `cache` is a name or a path. */
  async draw(cache: string, frames: readonly number[]): Promise<Map<number, Picture>> {
    const drawing = { kind: STAGE, plan: FURRY_SHOT }
    const catalogue = new Catalogue([] as Resource[])
    const { files } = await this.renderer(cache).draw(drawing, catalogue, 'final', frames)
    const pictures = frames.map(async (frame) => [frame, await readPicture(files[plateName(frame)] ?? '')] as const)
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
      look: new BlenderLook('daylight', DRAWN, join(parts, 'profiles/daylight')),
      cacheFolder: resolve(this.folder, 'caches', cache),
    })
  }
}
