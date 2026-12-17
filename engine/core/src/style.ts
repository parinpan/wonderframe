import type { Format } from './format'
import type { Profile } from './profile'
import type { Rectangle } from './rectangle'

/** A profile's pixel sizes are written for a picture whose shorter side is this. */
const REFERENCE_PX = 1080

type Type = NonNullable<Profile['type']>
type Parts = Required<Pick<Profile, 'speech' | 'colour' | 'standards'>>

/** A profile fitted to a format. This is what everything downstream reads. */
export interface Style extends Omit<Profile, 'extensions' | 'type' | keyof Parts>, Readonly<Parts> {
  readonly type: Required<Type>
  readonly format: Format
  /** Multiply any size written for the reference picture by this. */
  readonly scale: number
  /** What the profile does not say. Its place is taken by nothings, and a film that needs it is refused. */
  readonly unstated: readonly StylePart[]
}

/**
 * As much of a style as whoever finishes a film is given. Cameras, pacing and standards have done their work by then,
 * so that changing them could not change a finished frame unseen.
 */
export interface FilmStyle extends Pick<Style, 'type' | 'colour' | 'format' | 'scale'> {
  readonly speech: Pick<Style['speech'], 'volume'>
}

/** The parts a profile may leave out, as it names them. */
export type StylePart = keyof Parts | 'type.captions' | 'type.labels' | 'type.titles'

/** Takes up no room and no time. No film is ever made with any of it. */
const NOTHING: Parts & { readonly type: Required<Type> } = {
  speech: { secondsPerCharacter: 0, pauseSeconds: {}, volume: 0 },
  colour: { ink: '', paper: '', stress: '' },
  standards: {
    longestStillSeconds: 0,
    mostHidden: 0,
    mostOutside: 0,
    smallestSubjectPx: 0,
    smallestGapPx: 0,
    mostCovering: 0,
  },
  type: {
    family: '',
    captions: {
      px: 0,
      weight: 0,
      lineHeight: 0,
      lines: 0,
      place: 'top',
      clearance: 0,
      longestPhrase: Number.MAX_SAFE_INTEGER,
      shortestPhrase: 0,
    },
    labels: { px: 0, weight: 0, lineHeight: 0, letterWidth: 0, gapPx: 0, widthPx: 0 },
    titles: { px: 0, weight: 0, lineHeight: 0, letterWidth: 0, widthPx: 0 },
  },
}

export function fitProfile({ extensions: _, ...profile }: Profile, format: Format): Style {
  const scale = Math.min(format.width, format.height) / REFERENCE_PX
  const { speech, colour, standards, type } = profile
  const stated: Readonly<Record<StylePart, unknown>> = {
    speech,
    colour,
    standards,
    'type.captions': type?.captions,
    'type.labels': type?.labels,
    'type.titles': type?.titles,
  }
  const { captions, labels, titles, family } = { ...NOTHING.type, ...type }
  const limits = standards ?? NOTHING.standards
  return {
    ...profile,
    speech: speech ?? NOTHING.speech,
    colour: colour ?? NOTHING.colour,
    format,
    scale,
    unstated: (Object.keys(stated) as StylePart[]).filter((part) => stated[part] === undefined),
    type: {
      family,
      captions: { ...captions, px: captions.px * scale },
      labels: {
        ...labels,
        px: labels.px * scale,
        gapPx: labels.gapPx * scale,
        widthPx: labels.widthPx * scale,
      },
      titles: { ...titles, px: titles.px * scale, widthPx: titles.widthPx * scale },
    },
    standards: {
      ...limits,
      smallestSubjectPx: limits.smallestSubjectPx * scale,
      smallestGapPx: limits.smallestGapPx * scale,
    },
  }
}

export function filmStyleOf({ type, colour, format, scale, speech: { volume } }: Style): FilmStyle {
  return { type, colour, format, scale, speech: { volume } }
}

/** All of it, whatever is safe. */
export function wholePicture({ width, height }: Format): Rectangle {
  return { left: 0, top: 0, width, height }
}

/** The strip of the safe area that belongs to captions. */
export function captionArea({ format, type: { captions } }: Pick<Style, 'format' | 'type'>): Rectangle {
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
