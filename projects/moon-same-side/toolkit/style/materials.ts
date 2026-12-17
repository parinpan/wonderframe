import { palette } from './palette'

export interface MaterialSpec {
  readonly colour: string
  readonly roughness: number
  readonly metalness: number
  readonly emissive?: string
  /** Multiply by the shading baked into the mesh, such as the Moon's dark seas. */
  readonly usesVertexColours?: boolean
}

const matte = { roughness: 0.92, metalness: 0 } as const

/** Keys are the semantic material slots that assets declare in their manifests. */
export const slotMaterials = {
  ocean: { colour: palette.sea, roughness: 0.55, metalness: 0 },
  land: { colour: palette.moss, ...matte },
  ice: { colour: palette.ice, ...matte },
  regolith: { colour: palette.moonstone, ...matte, usesVertexColours: true },
  shell: { colour: palette.clay, roughness: 0.6, metalness: 0 },
  screen: { colour: palette.ink, roughness: 0.35, metalness: 0 },
  eye: { colour: palette.chalk, roughness: 0.5, metalness: 0, emissive: palette.chalk },
  limb: { colour: palette.petrol, roughness: 0.7, metalness: 0 },
  brass: { colour: palette.brass, roughness: 0.4, metalness: 0.15 },
} as const satisfies Record<string, MaterialSpec>

export type MaterialSlot = keyof typeof slotMaterials
