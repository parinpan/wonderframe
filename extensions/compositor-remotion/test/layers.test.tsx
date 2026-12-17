import type { FilmStyle, Mask } from '@wonderframe/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { Layers } from '../src/layers'
import { OWN_PLAYERS } from '../src/players'
import type { ServedLayer } from '../src/served'

/* What reaches the browser for one frame of a shot. Proofs 5 and 11 look at real frames. */

// Remotion's own picture only works inside a running film, where it makes a frame wait for it.
vi.mock('remotion', () => ({
  Img: ({ src, style }: { src: string; style: object }) => <img alt="" src={src} style={style} />,
  staticFile: (path: string) => path,
}))

const AREA = { left: 10, top: 20, width: 300, height: 100 }
const PLACE = { left: -5, top: 6, width: 70, height: 80 }

function layer(name: string, change: Partial<ServedLayer> = {}): ServedLayer {
  const source = { player: 'still', files: {}, isKept: false, data: { file: `${name}.svg`, ...PLACE } }
  return { name, folder: `one/${name}/v1`, area: AREA, mask: null, opacity: [0, 0.5, 1], source, ...change }
}
const drawn = (layers: readonly ServedLayer[], frame = 1) =>
  renderToStaticMarkup(<Layers layers={layers} frame={frame} style={{} as FilmStyle} players={OWN_PLAYERS} />)

test('layers lie in the order given, each in its own box and as solid as that frame says', () => {
  const html = drawn([layer('back'), layer('front', { opacity: [1, 1, 0] })])
  expect(html.indexOf('back.svg')).toBeLessThan(html.indexOf('front.svg'))
  expect(html).toMatch(/left:10px;top:20px;width:300px;height:100px;opacity:0\.5/)
  expect(drawn([layer('back')], 0)).toContain('opacity:0"')
  expect(drawn([layer('back')], 2)).toContain('opacity:1"')
})

test('no player can put itself over the layers in front of it', () => {
  expect(drawn([layer('back')])).toContain('isolation:isolate')
})

test('a still is where its kind put it, and a numbered picture is that of the frame', () => {
  expect(drawn([layer('card')])).toMatch(/left:-5px;top:6px;width:70px;height:80px/)
  expect(drawn([layer('card')])).toContain('one/card/v1/source/card.svg')
  const plates = { player: 'frames', files: {}, isKept: true, data: null }
  expect(drawn([layer('scene', { source: plates })])).toContain('one/scene/v1/source/0001.png')
})

test('a mask is drawn as it was told, and its picture is not the picture of the layer', () => {
  const masked = (mask: Mask) => drawn([layer('mask', { mask })])
  expect(masked({ shape: 'ellipse' })).toContain('clip-path:ellipse(50% 50%)')
  expect(masked({ shape: 'rounded', cornerPx: 12 })).toContain('border-radius:12px')
  const html = masked({ picture: '/film/blue.svg' })
  expect(html).toMatch(/mask-image:url\([^)]*one\/mask\/v1\/mask\.svg/)
  expect(html).toContain('one/mask/v1/source/mask.svg')
})

test('a film without the player it needs is refused', () => {
  const foreign = { player: 'yard/globe', files: {}, isKept: true, data: null }
  expect(() => drawn([layer('globe', { source: foreign })])).toThrow('no player "yard/globe"')
})
