import type { BodyId, CharacterId } from '@wonderframe/assets'
import type { SatelliteSpin } from '../choreography/satellite-orbit'

export interface SurfaceViewProps {
  /** What hangs in the sky, shown with the face we see from Earth. */
  readonly body: BodyId
  readonly character: CharacterId
  /** Tells viewers what is not to scale. */
  readonly note: string
}

export interface OrbitProps {
  readonly primary: BodyId
  readonly satellite: BodyId
  readonly spin: SatelliteSpin
  /** Where on the orbit the scene opens, in degrees. */
  readonly startDegrees: number
  readonly revolutions: number
  readonly heading: string
  /** Counts up over the motion, for example to the length of an orbit. */
  readonly counter?: { readonly to: number; readonly unit: string }
  readonly note: string
}

export interface TrueScaleProps {
  readonly primary: BodyId
  readonly satellite: BodyId
  readonly distanceKm: number
  readonly distanceLabel: string
  readonly term: string
  readonly note: string
}

export interface TemplateProps {
  readonly 'surface-view': SurfaceViewProps
  readonly orbit: OrbitProps
  readonly 'true-scale': TrueScaleProps
}

export type TemplateId = keyof TemplateProps
