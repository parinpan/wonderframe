import type { Format } from './format'
import type { Profile } from './profile'
import type { Rectangle } from './rectangle'

/** A profile's pixel sizes are written for a picture whose shorter side is this. */
const REFERENCE_PX = 1080

/** A profile fitted to a format. This is what everything downstream reads. */
export interface Style extends Omit<Profile, 'looks'> {
  readonly format: Format
  /** Multiply any size written for the reference picture by this. */
  readonly scale: number
}

export function fitProfile({ looks: _, ...profile }: Profile, format: Format): Style {
  const scale = Math.min(format.width, format.height) / REFERENCE_PX
  const { type, standards } = profile
  const { captions, labels, titles } = type
  return {
    ...profile,
    format,
    scale,
    type: {
      ...type,
      captions: { ...captions, px: captions.px * scale },
      labels: {
        ...labels,
        px: labels.px * scale,
        gapPx: labels.gapPx * scale,
        widthPx: labels.widthPx * scale,
      },
      ...(titles && { titles: { ...titles, px: titles.px * scale, widthPx: titles.widthPx * scale } }),
    },
    standards: {
      ...standards,
      smallestSubjectPx: standards.smallestSubjectPx * scale,
      smallestGapPx: standards.smallestGapPx * scale,
    },
  }
}

/** All of it, whatever is safe. */
export function wholePicture({ width, height }: Format): Rectangle {
  return { left: 0, top: 0, width, height }
}

/** The strip of the safe area that belongs to captions. */
export function captionArea({ format, type: { captions } }: Style): Rectangle {
  const { left, top, width, height } = format.safeArea
  const strip = captions.px * captions.lineHeight * captions.lines
  return { left, width, height: strip, top: captions.place === 'top' ? top : top + height - strip }
}

/** Where a subject may sit: the safe area, less the room captions need. */
export function pictureArea(style: Style): Rectangle {
  const { left, top, width, height } = style.format.safeArea
  const { px, clearance, place } = style.type.captions
  const captions = Math.ceil(captionArea(style).height + px * clearance)
  return { left, width, height: height - captions, top: place === 'top' ? top + captions : top }
}
