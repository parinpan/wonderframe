import type { FilmInProgress, FilmStyle, Standing } from '@wonderframe/core'
import type { ComponentType, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'
import { filmRoot } from '../src/film'
import { Latest, type LiveFilmProps } from '../src/latest'
import { liveFilmRoot } from '../src/live-film'
import { FramesPlayer } from '../src/players/frames'
import type { ServedLayer } from '../src/served'
import type { Skin } from '../src/skin'

/* What a person sees in a preview, and never in a film. Remotion's own parts only work inside a running one. */

interface SequenceProps {
  readonly from: number
  readonly durationInFrames?: number
  readonly children: ReactNode
}
const now = vi.hoisted(() => ({ frame: 0, props: {} as object }))
vi.mock('remotion', async () => {
  const { createContext, useContext } = await import('react')
  const Offset = createContext(0)
  const useCurrentFrame = () => now.frame - useContext(Offset)
  const Sequence = ({ from, durationInFrames, children }: SequenceProps) => {
    const frame = useCurrentFrame()
    const isOver = durationInFrames !== undefined && frame >= from + durationInFrames
    return frame < from || isOver ? null : <Offset value={from}>{children}</Offset>
  }
  return {
    AbsoluteFill: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    Composition: ({ id, component: Shown }: { id: string; component: ComponentType }) =>
      id === 'film' ? <Shown /> : null,
    Img: ({ src }: { src: string }) => <img alt="" src={src} />,
    Sequence,
    getInputProps: () => now.props,
    getRemotionEnvironment: () => ({ isStudio: true }),
    staticFile: (path: string) => path,
    useCurrentFrame,
  }
})
vi.mock('@remotion/media', () => ({ Audio: () => null }))
vi.mock('../src/use-typeface', () => ({ useTypeface: () => undefined }))

const NOTHING = () => null
const SKIN = { Finish: NOTHING, Labels: NOTHING, Captions: NOTHING, Title: NOTHING } as unknown as Skin
const STYLE = {
  format: { width: 100, height: 100, fps: 25 },
  colour: { ink: '#000000', paper: '#ffffff' },
  speech: { volume: 1 },
  type: {},
} as unknown as FilmStyle
const AREA = { left: 0, top: 0, width: 100, height: 100 }
const FIRST_SHOT_FRAMES = 10

function layer(standing: readonly Standing[], shown: readonly (string | null)[]): ServedLayer {
  const source = { player: 'frames', files: {}, isKept: true, data: { shown } }
  return { name: 'scene', folder: 'f', area: AREA, mask: null, opacity: [], source, standing }
}

/** Two shots, so that a frame of the film is not a frame of its shot. */
function film(standing: readonly Standing[], problems: readonly string[] = []): LiveFilmProps {
  const words = { labels: [], titles: [], captions: null, speech: null }
  const shown = standing.map((state, index) => (state === 'none' ? null : `picture-${index}.png`))
  const first = { id: 'one', startFrame: 0, durationInFrames: FIRST_SHOT_FRAMES, layers: [], ...words }
  const second = { id: 'two', startFrame: FIRST_SHOT_FRAMES, durationInFrames: standing.length, ...words }
  const shots = [first, { ...second, layers: [layer(standing, shown)] }]
  return { durationInFrames: 20, style: STYLE, shots, problems } as unknown as LiveFilmProps
}

function seen(Root: ComponentType, frame = 0): string {
  now.frame = frame
  return renderToStaticMarkup(<Root />)
}
function previewed(props: LiveFilmProps, frame: number): string {
  now.props = props
  return seen(liveFilmRoot(SKIN, {}), frame)
}
afterEach(() => vi.unstubAllGlobals())

test('a preview admits what each picture is, on the very frame where it is so', () => {
  const states = film(['right', 'nearby', 'old', 'none', 'guess'])
  const said = [0, 1, 2, 3, 4].map((frame) => previewed(states, FIRST_SHOT_FRAMES + frame))
  expect(said[0]).not.toContain('scene:')
  for (const [index, words] of ['nearest picture', 'out of date', 'no picture yet', 'not measured'].entries()) {
    expect(said[index + 1]).toMatch(new RegExp(`scene: [^<]*${words}`))
  }
  expect(previewed(states, 2)).not.toContain('scene:')
})

test('problems are shown, and how many more there are', () => {
  const many = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((word) => `problem ${word}`)
  const html = previewed(film(['right'], many), 0)
  expect(html).toContain('problem one')
  expect(html).not.toContain('problem six')
  expect(html).toContain('and 2 more')
})

test('a finished film says nothing of itself, whatever it was given', () => {
  now.props = film(['old', 'none'], ['a problem'])
  const Root = filmRoot(SKIN, {})
  expect(seen(Root, FIRST_SHOT_FRAMES)).toContain('picture-0.png')
  for (const frame of [FIRST_SHOT_FRAMES, FIRST_SHOT_FRAMES + 1]) {
    expect(seen(Root, frame)).not.toMatch(/scene|problem|out of date|no picture/)
  }
})

test('numbered pictures are those of the frame, or whichever it was told to show', () => {
  const size = { width: 1, height: 1 }
  const at = (frame: number, data: unknown) =>
    renderToStaticMarkup(
      <FramesPlayer data={data} frame={frame} size={size} style={STYLE} fileAt={(file) => `at/${file}`} />,
    )
  expect(at(3, null)).toContain('at/0003.png')
  const told = { shown: ['a.png', 'b.png', null] }
  expect(at(0, told)).toContain('at/a.png')
  expect(at(1, told)).toContain('at/b.png')
  expect(at(2, told)).toBe('')
})

test('the page follows the newest film, never one that a browser kept, and tells everyone once for each', async () => {
  vi.useFakeTimers()
  try {
    let answer = JSON.stringify(film(['old'], ['first']))
    const fetched = vi.fn(async (_: string, __: RequestInit) => new Response(answer))
    vi.stubGlobal('fetch', fetched)
    const latest = new Latest(film(['none']))
    const heard = vi.fn()
    latest.subscribe(heard)
    const stop = latest.follow()
    await vi.advanceTimersByTimeAsync(0)
    expect(latest.read().problems).toEqual(['first'])
    expect(fetched.mock.calls[0]).toEqual(['film.json', { cache: 'no-store' }])
    await vi.advanceTimersByTimeAsync(2000)
    expect(heard).toHaveBeenCalledTimes(1)
    answer = JSON.stringify(film(['right'], []) satisfies Partial<FilmInProgress>)
    await vi.advanceTimersByTimeAsync(1000)
    expect(latest.read().problems).toEqual([])
    expect(heard).toHaveBeenCalledTimes(2)
    stop()
    const asked = fetched.mock.calls.length
    await vi.advanceTimersByTimeAsync(2000)
    expect(fetched.mock.calls.length).toBe(asked)
  } finally {
    vi.useRealTimers()
  }
})
