import { palette } from './palette'

export interface LightingSpec {
  readonly key: { readonly colour: string; readonly intensity: number; readonly from: readonly [number, number, number] }
  readonly fill: { readonly sky: string; readonly ground: string; readonly intensity: number }
}

/** One hard key and one soft tinted fill. Shadows stay readable, never black. */
export const lighting = {
  moonlitGround: {
    key: { colour: '#f1efe6', intensity: 3.3, from: [-3.5, 3.6, 8] },
    fill: { sky: palette.fog, ground: palette.petrol, intensity: 0.9 },
  },
  sunlitSpace: {
    key: { colour: '#fff3dc', intensity: 3.2, from: [-5, 3, 6] },
    fill: { sky: palette.dusk, ground: palette.petrol, intensity: 1.5 },
  },
  fullFace: {
    key: { colour: '#fff6e6', intensity: 2.7, from: [-2, 2, 8] },
    fill: { sky: palette.dusk, ground: palette.petrol, intensity: 1.1 },
  },
} as const satisfies Record<string, LightingSpec>

export type LightingPreset = keyof typeof lighting
