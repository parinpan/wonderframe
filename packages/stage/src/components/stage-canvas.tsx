import { lighting, type LightingPreset } from '@wonderframe/style'
import { ThreeCanvas } from '@remotion/three'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect, type ReactNode } from 'react'
import { NeutralToneMapping, PerspectiveCamera } from 'three'
import type { Shot } from '../choreography/shot'

const KEY_LIGHT_DISTANCE = 4
const SHADOW_MAP_PIXELS = 2048

function ShotCamera({ shot, aspect }: { shot: Shot; aspect: number }) {
  const camera = useThree((state) => state.camera)
  useLayoutEffect(() => {
    if (camera instanceof PerspectiveCamera) shot.aim(camera, aspect)
  }, [camera, shot, aspect])
  return null
}

/**
 * One lit 3D view. Shadows are opt-in: with distances compressed, bodies in
 * space would cast eclipses that never happen.
 */
export function StageCanvas({
  width,
  height,
  shot,
  light,
  shadowRadius,
  children,
}: {
  width: number
  height: number
  shot: Shot
  light: LightingPreset
  shadowRadius?: number
  children: ReactNode
}) {
  const { key, fill } = lighting[light]
  const reach = shadowRadius ?? 1
  return (
    <ThreeCanvas
      width={width}
      height={height}
      shadows={shadowRadius !== undefined}
      gl={{ antialias: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = NeutralToneMapping
      }}
    >
      <ShotCamera shot={shot} aspect={width / height} />
      <hemisphereLight args={[fill.sky, fill.ground, fill.intensity]} />
      <directionalLight
        color={key.colour}
        intensity={key.intensity}
        position={[key.from[0] * KEY_LIGHT_DISTANCE, key.from[1] * KEY_LIGHT_DISTANCE, key.from[2] * KEY_LIGHT_DISTANCE]}
        castShadow={shadowRadius !== undefined}
        shadow-mapSize={[SHADOW_MAP_PIXELS, SHADOW_MAP_PIXELS]}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-far={120}
        shadow-normalBias={0.02}
      />
      {children}
    </ThreeCanvas>
  )
}
