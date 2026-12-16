import { registry, type AssetId } from '@wonderframe/assets'
import { modelUrls } from '@wonderframe/assets/models'
import { slotMaterials, type MaterialSlot, type MaterialSpec } from '@wonderframe/style'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useDelayRender } from 'remotion'
import { Color, Mesh, MeshStandardMaterial, type AnimationClip, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

interface LoadedAsset {
  readonly scene: Object3D
  readonly clips: readonly AnimationClip[]
}

const LibraryContext = createContext<ReadonlyMap<AssetId, LoadedAsset> | null>(null)

function isMaterialSlot(name: string): name is MaterialSlot {
  return name in slotMaterials
}

/** GLBs name their material slots; the style package decides what each looks like. */
function dress(scene: Object3D): void {
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const slot: string = node.material.name
    if (!isMaterialSlot(slot)) throw new Error(`no style for material slot "${slot}"`)
    const spec: MaterialSpec = slotMaterials[slot]
    node.material = new MeshStandardMaterial({
      name: slot,
      color: spec.colour,
      roughness: spec.roughness,
      metalness: spec.metalness,
      emissive: new Color(spec.emissive ?? '#000000'),
      vertexColors: spec.usesVertexColours ?? false,
    })
    node.castShadow = true
    node.receiveShadow = true
    node.frustumCulled = false
  })
}

async function load(id: AssetId): Promise<readonly [AssetId, LoadedAsset]> {
  const gltf = await new GLTFLoader().loadAsync(modelUrls[id])
  dress(gltf.scene)
  return [id, { scene: gltf.scene, clips: gltf.animations }]
}

/** Loads every GLB an episode needs before any frame is drawn. */
export function AssetLibrary({ ids, children }: { ids: readonly AssetId[]; children: ReactNode }) {
  const { delayRender, continueRender, cancelRender } = useDelayRender()
  const [handle] = useState(() => delayRender(`loading assets: ${ids.join(', ')}`))
  const [assets, setAssets] = useState<ReadonlyMap<AssetId, LoadedAsset> | null>(null)

  useEffect(() => {
    Promise.all(ids.map(load)).then((entries) => setAssets(new Map(entries)), cancelRender)
  }, [ids, cancelRender])

  useEffect(() => {
    if (assets) continueRender(handle)
  }, [assets, handle, continueRender])

  return assets && <LibraryContext value={assets}>{children}</LibraryContext>
}

/** A private copy of an asset, safe to pose without affecting other scenes. */
export function useAssetInstance(id: AssetId): LoadedAsset {
  const library = useContext(LibraryContext)
  const asset = library?.get(id)
  if (!asset) throw new Error(`asset "${registry[id].name}" is not in this episode's library`)
  return useMemo(() => ({ scene: clone(asset.scene), clips: asset.clips }), [asset])
}
