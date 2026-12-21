/** No local rendering (plan §16, G11): the plants that need no source file. The others are in the boundary test. */
import { afterAll, describe, expect, it } from 'vitest'
import { runTool, type Tool } from '../engine/cli/src/spawn'
import { writeNew, writeWhole } from '../engine/cli/src/write'
import { checkCreate } from '../infra/runpod/create'
import { makeRoot, removeRoot } from './support/workdir'

const root = makeRoot('render')
afterAll(() => removeRoot(root))

const bytes = (...values: (number | string)[]) =>
  Buffer.concat(values.map((v) => (typeof v === 'string' ? Buffer.from(v, 'latin1') : Buffer.from([v]))))

const MEDIA: [string, Buffer][] = [
  ['PNG', bytes(0x89, 'PNG\r\n', 0x1a, '\n')],
  ['JPEG', bytes(0xff, 0xd8, 0xff, 0xe0)],
  ['MP4 or MOV', bytes(0, 0, 0, 0x20, 'ftypisom')],
  ['Matroska', bytes(0x1a, 0x45, 0xdf, 0xa3)],
  ['WAV', bytes('RIFF', 0, 0, 0, 0, 'WAVE')],
  ['ID3', bytes('ID3', 4, 0)],
  ['EXR', bytes(0x76, 0x2f, 0x31, 0x01)],
]

describe('no local rendering', () => {
  it.each(MEDIA)('refuses to write a %s', (_name, data) => {
    const file = `${root.dir}/frame-${_name}`
    expect(() => writeWhole(file, data)).toThrow('WF-E-MEDIA-WRITE')
    expect(() => writeNew(file, data)).toThrow('WF-E-MEDIA-WRITE')
  })

  it.each(['blender', 'ffmpeg', '/usr/local/bin/ffmpeg', 'node'])('refuses to start %s', (program) => {
    expect(() => runTool(program as Tool, [])).toThrow('WF-E-SPAWN')
  })

  it('refuses a create body with no explicit GPU', () => {
    const body = {
      stopAt: 'x',
      restarts: { policy: 'NEVER', terminateOnExit: true },
      ports: ['22/tcp'],
      cloud: 'SECURE',
    }
    const context = {
      images: {},
      privateRepositories: [],
      credentials: {},
      dataCenterIds: ['x'],
      gpuId: 'x',
      diskGb: 40,
      minCuda: '12.9',
    }
    expect(checkCreate(body, context)).toMatchObject({ refused: 'WF-E-REQUEST', why: expect.stringContaining('gpu:') })
  })
})
