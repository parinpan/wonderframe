import type { FilmStyle, LabelBox } from '@wonderframe/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { LeaderLabels, SpokenCaptions } from '../src/kit'

/* The kit is a pure function of what it is given, so it can be checked without a browser. */

const FPS = 10
const style = {
  scale: 1,
  colour: { ink: 'ink', paper: 'paper', stress: 'stress' },
  format: { fps: FPS, width: 100, height: 100 },
  type: { family: 'Any', captions: {}, labels: {} },
} as unknown as FilmStyle

const CAPTIONS = {
  enterSeconds: 0.2,
  lingerSeconds: 0.2,
  leaveSeconds: 0.1,
  lightsBeforeSeconds: 0,
  litAfterSeconds: 0.1,
  risePx: 0,
  waitingOpacity: 0.5,
  easing: (share: number) => share,
  shade: { opacity: 0, height: 1, solid: 0 },
  shadows: [],
  letterSpacing: '0',
}
const phrase = (startSeconds: number, endSeconds: number, ...texts: string[]) => ({
  startSeconds,
  endSeconds,
  words: texts.map((text, index) => ({ text, startSeconds: startSeconds + index * 0.4 })),
})
const captions = {
  area: { left: 0, top: 0, width: 100, height: 10 },
  phrases: [phrase(1, 2, 'Lift', 'it,'), phrase(2, 3, 'then', 'pour.')],
}
const caption = (seconds: number) =>
  renderToStaticMarkup(createElement(SpokenCaptions, { captions, style, frame: seconds * FPS, look: CAPTIONS }))

test('a phrase shows while it is said, drops its last comma, and lights its words in turn', () => {
  expect(caption(0.5)).toBe('')
  expect(caption(1.2)).toMatch(/opacity:1[^>]*>Lift .*opacity:0.5[^>]*>it </)
  expect(caption(1.6)).toMatch(/opacity:1[^>]*>it </)
  expect(caption(2.5)).toContain('then')
  expect(caption(3.5)).toBe('')
})

test('a label points at where its subject is on that very frame, and is gone before and after', () => {
  const sizes = { gapPx: 1, linePx: 1, dotPx: 1, lineShadowPx: 0, letterSpacing: '0', shadows: [] }
  const look = { enterSeconds: 0.1, easing: (share: number) => share, leaveSeconds: 0.1, ...sizes }
  const label = { target: 'a.lid', text: 'Lid', side: 'left', startFrame: 5, endFrame: 8 }
  const subject = [null, [61, 0, 90, 10], [72, 0, 90, 10]]
  const box = { left: 0, top: 0, width: 20, height: 10, lines: ['Lid'], label, subject } as unknown as LabelBox
  const drawn = (frame: number) =>
    renderToStaticMarkup(createElement(LeaderLabels, { labels: [box], style, frame, look }))
  expect([4, 5, 8].map(drawn)).toEqual(['', '', ''])
  expect(drawn(6)).toContain('cx="61"')
  expect(drawn(7)).toContain('cx="72"')
})
