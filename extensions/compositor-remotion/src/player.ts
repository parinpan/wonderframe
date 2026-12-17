import type { FilmStyle } from '@wonderframe/core'
import type { ComponentType } from 'react'

/**
 * Shows one source, filling the box it is put in. It is given its frame, and must look at nothing else: no clock, no
 * dice, and no memory of the frame before.
 */
export interface PlayerProps {
  /** The source's own data. */
  readonly data: unknown
  /** Within the shot. */
  readonly frame: number
  /** Of its box, in pixels. */
  readonly size: { readonly width: number; readonly height: number }
  readonly style: FilmStyle
  /** Where one of the source's files is served. */
  readonly fileAt: (name: string) => string
}

export type Player = ComponentType<PlayerProps>
export type Players = Readonly<Record<string, Player>>
