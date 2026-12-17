import type { Profile } from '@wonderframe/core/production'
import { useEffect, useState } from 'react'
import { useDelayRender } from 'remotion'

/** Holds the first frame until the profile's typeface can be drawn. */
export function useTypeface({ family, captionPx, captionWeight }: Profile['type']): void {
  const { delayRender, continueRender, cancelRender } = useDelayRender()
  const [handle] = useState(() => delayRender('Loading the typeface'))
  useEffect(() => {
    document.fonts.load(`${captionWeight} ${captionPx}px "${family}"`).then(() => continueRender(handle), cancelRender)
  }, [handle, continueRender, cancelRender, family, captionPx, captionWeight])
}
