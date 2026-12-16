import { typography } from '@wonderframe/style'
import bricolage from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2'
import { useEffect, useState } from 'react'
import { useDelayRender } from 'remotion'

/** Holds rendering until the bundled typeface is ready. No network needed. */
export function useTypeface(): void {
  const { delayRender, continueRender, cancelRender } = useDelayRender()
  const [handle] = useState(() => delayRender('loading typeface'))
  useEffect(() => {
    const face = new FontFace(typography.family, `url(${bricolage}) format("woff2")`, { weight: '200 800' })
    face.load().then((loaded) => {
      document.fonts.add(loaded)
      continueRender(handle)
    }, cancelRender)
  }, [handle, continueRender, cancelRender])
}
