import type { Skin, TitlesProps } from './skin'

/** The look's own titles. One that sets a type for them but cannot draw them would lose words without a sound. */
export function Titles({ skin, ...props }: TitlesProps & { readonly skin: Skin }) {
  if (props.titles.length === 0) return null
  if (!skin.Titles) throw new Error('this film writes titles, and its look says how large they are but draws none')
  return <skin.Titles {...props} />
}
