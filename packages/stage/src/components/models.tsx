import { registry, type BodyId, type CharacterId } from '@wonderframe/assets'
import type { ThreeElements } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import { AnimationMixer } from 'three'
import type { Performance } from '../choreography/performance'
import { useAssetInstance } from './asset-library'

type GroupProps = Omit<ThreeElements['group'], 'children' | 'id'>

/** A planet or moon at its real size: one unit is 1,000 km. */
export function Body({ id, ...group }: { id: BodyId } & GroupProps) {
  const { scene } = useAssetInstance(id)
  return (
    <group {...group}>
      <primitive object={scene} />
    </group>
  )
}

/** A character posed purely by frame, so any frame can be drawn on its own. */
export function Character({
  id,
  performance,
  frame,
  ...group
}: { id: CharacterId; performance: Performance; frame: number } & GroupProps) {
  const { scene, clips } = useAssetInstance(id)
  const mixer = useMemo(() => new AnimationMixer(scene), [scene])

  useLayoutEffect(() => {
    const durations: Record<string, { seconds: number; loop: boolean }> = registry[id].clips
    mixer.stopAllAction()
    for (const state of performance.at(frame)) {
      const clip = clips.find((candidate) => candidate.name === state.clip)
      const timing = durations[state.clip]
      if (!clip || !timing) throw new Error(`${id} has no clip "${state.clip}"`)
      const action = mixer.clipAction(clip)
      action.play()
      action.setEffectiveWeight(state.weight)
      action.time = timing.loop ? state.seconds % timing.seconds : Math.min(state.seconds, timing.seconds)
    }
    mixer.update(0)
  }, [clips, frame, id, mixer, performance])

  return (
    <group {...group}>
      <primitive object={scene} />
    </group>
  )
}
