import {
  defineLayer,
  type Edges,
  type KnownParts,
  NameSchema,
  OwnPictureSchema,
  type Rectangle,
} from '@wonderframe/core'
import { z } from 'zod'
import { pictureSize } from '../picture/size'

/** The player that every compositor brings for one file shown throughout. */
const STILL = 'still'
const ShareSchema = z.number().min(0).max(1)
const WHOLE = 'whole'

/** One drawing, photo or diagram, for as long as the shot lasts. */
export default defineLayer({
  data: z.strictObject({
    file: OwnPictureSchema,
    /** `whole` shows all of it and may leave the sides empty. `fill` covers the area and may cut the picture. */
    fit: z.enum(['whole', 'fill']),
    /** Parts of the drawing that labels may point at, in shares of the picture. */
    parts: z
      .record(
        NameSchema,
        z.strictObject({ left: ShareSchema, top: ShareSchema, width: ShareSchema, height: ShareSchema }),
      )
      .optional(),
  }),
  files: ({ file }) => [file],
  open({ file, fit, parts = {} }, { name, size, file: given, report }) {
    const picture = given(file)
    const own = picture && pictureSize(picture.bytes)
    if (picture && !own)
      report(`"${file}" does not say how large it is; an .svg needs a viewBox, and a photo its whole file`)
    const shown = own ? fitted(own, size, fit) : { left: 0, top: 0, ...size }
    const named = { [WHOLE]: { left: 0, top: 0, width: 1, height: 1 }, ...parts }
    return {
      members: [],
      controls: [],
      parts: Object.keys(named).map((part) => `${name}.${part}`),
      finish({ durationInFrames }) {
        const everyFrame = (edges: Edges) => Array.from({ length: durationInFrames }, () => edges)
        const known: KnownParts = Object.fromEntries(
          Object.entries(named).map(([part, share]) => [`${name}.${part}`, everyFrame(edgesOf(share, shown))]),
        )
        const files = { [file]: picture?.path ?? '' }
        return {
          plan: null,
          source: { player: STILL, files, isKept: false, data: { file, ...shown } },
          covers: shown,
          parts: known,
        }
      },
    }
  },
})

/** Where the picture lands in its area, in the area's own pixels. */
function fitted(own: Size, area: Size, fit: 'whole' | 'fill'): Rectangle {
  const [across, down] = [area.width / own.width, area.height / own.height]
  const scale = fit === 'whole' ? Math.min(across, down) : Math.max(across, down)
  const [width, height] = [own.width * scale, own.height * scale]
  return { left: (area.width - width) / 2, top: (area.height - height) / 2, width, height }
}

type Size = Pick<Rectangle, 'width' | 'height'>

function edgesOf(share: Rectangle, { left, top, width, height }: Rectangle): Edges {
  const [from, above] = [left + share.left * width, top + share.top * height]
  return [from, above, from + share.width * width, above + share.height * height]
}
