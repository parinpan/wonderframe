import type { FilmStyle } from '@wonderframe/core'
import { useEffect, useState } from 'react'
import { useDelayRender } from 'remotion'

/** Holds the first frame until the profile's typeface can be drawn. */
export function useTypeface({ family, captions: { px, weight } }: FilmStyle['type']): void {
  const { delayRender, continueRender, cancelRender } = useDelayRender()
  const [handle] = useState(() => delayRender('Loading the typeface'))
  useEffect(() => {
    document.fonts.load(`${weight} ${px}px "${family}"`).then(() => continueRender(handle), cancelRender)
  }, [handle, continueRender, cancelRender, family, px, weight])
}
