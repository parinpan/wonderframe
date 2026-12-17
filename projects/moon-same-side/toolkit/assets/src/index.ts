import { registry } from './registry.generated'

export { registry }

export type AssetId = keyof typeof registry
export type BodyId = { [Id in AssetId]: (typeof registry)[Id] extends { radiiKm: object } ? Id : never }[AssetId]
export type CharacterId = { [Id in AssetId]: (typeof registry)[Id] extends { clips: { idle: object } } ? Id : never }[AssetId]
export type ClipOf<Id extends AssetId> = keyof (typeof registry)[Id]['clips'] & string

export function isAssetId(value: unknown): value is AssetId {
  return typeof value === 'string' && Object.hasOwn(registry, value)
}
