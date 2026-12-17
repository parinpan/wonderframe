import type { FilmStyle } from '@wonderframe/core'

/** A soft dark edge in the look's ink, which keeps something readable over a bright picture. Sizes are for the reference picture. */
export interface Shadow {
  readonly downPx: number
  readonly blurPx: number
  readonly opacity: number
}

/** As CSS writes it, for text. */
export function textShadow(shadows: readonly Shadow[], { colour: { ink }, scale }: FilmStyle): string {
  return shadows
    .map(({ downPx, blurPx, opacity }) => {
      return `0 ${downPx * scale}px ${blurPx * scale}px color-mix(in srgb, ${ink} ${opacity * 100}%, transparent)`
    })
    .join(', ')
}
