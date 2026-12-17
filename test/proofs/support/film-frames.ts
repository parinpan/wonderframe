import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ROOT } from '../../repository'
import { type Picture, readPicture } from './picture'

const run = promisify(execFile)
/** Remotion brings its own ffmpeg. */
const COMPOSITOR = join(ROOT, 'extensions/compositor-remotion')

/** Some frames of a finished video, by number. */
export async function framesOfVideo(video: string, frames: readonly number[]): Promise<Map<number, Picture>> {
  const folder = await mkdtemp(join(tmpdir(), 'wonderframe-video-'))
  try {
    const args = ['remotion', 'ffmpeg', '-loglevel', 'error', '-i', video, join(folder, '%04d.png')]
    await run('npx', args, { cwd: COMPOSITOR })
    const pictures = frames.map(
      // It counts from one.
      async (frame) => [frame, await readPicture(join(folder, `${String(frame + 1).padStart(4, '0')}.png`))] as const,
    )
    return new Map(await Promise.all(pictures))
  } finally {
    await rm(folder, { recursive: true })
  }
}
