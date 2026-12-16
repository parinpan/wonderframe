import { palette, type PaletteColour } from '@wonderframe/style'
import { useMemo } from 'react'
import { random } from 'remotion'
import { CatmullRomCurve3, Vector3 } from 'three'

const STAR_LAYERS = [
  { count: 420, pixels: 2, opacity: 0.45 },
  { count: 90, pixels: 3.5, opacity: 0.8 },
] as const

/** Decorative, seeded star field. It is not a real sky. */
export function Starfield({ radius, seed }: { radius: number; seed: string }) {
  const layers = useMemo(
    () =>
      STAR_LAYERS.map((layer, layerIndex) => {
        const positions = new Float32Array(layer.count * 3)
        for (let star = 0; star < layer.count; star++) {
          const y = random(`${seed}-${layerIndex}-${star}-y`) * 2 - 1
          const angle = random(`${seed}-${layerIndex}-${star}-a`) * Math.PI * 2
          const ring = Math.sqrt(1 - y * y)
          positions.set([Math.cos(angle) * ring * radius, y * radius, Math.sin(angle) * ring * radius], star * 3)
        }
        return { ...layer, positions }
      }),
    [radius, seed],
  )
  return layers.map((layer) => (
    <points key={layer.pixels} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[layer.positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={palette.chalk}
        size={layer.pixels}
        sizeAttenuation={false}
        transparent
        opacity={layer.opacity}
        depthWrite={false}
      />
    </points>
  ))
}

export function OrbitPath({ radius, thickness }: { radius: number; thickness: number }) {
  return (
    <mesh rotation-x={Math.PI / 2}>
      <torusGeometry args={[radius, thickness, 8, 240]} />
      <meshBasicMaterial color={palette.fog} transparent opacity={0.4} toneMapped={false} />
    </mesh>
  )
}

/** A thin straight line between two points. */
export function SightLine({
  from,
  to,
  thickness,
  colour,
  opacity,
}: {
  from: readonly [number, number, number]
  to: readonly [number, number, number]
  thickness: number
  colour: PaletteColour
  opacity: number
}) {
  const curve = new CatmullRomCurve3([new Vector3(...from), new Vector3(...to)])
  return (
    <mesh>
      <tubeGeometry args={[curve, 1, thickness, 8]} />
      <meshBasicMaterial color={palette[colour]} transparent opacity={opacity} toneMapped={false} />
    </mesh>
  )
}

/** Marks a spot on a body. Points along +X from `surfaceRadius`, like 0° longitude. */
export function FacingPointer({
  surfaceRadius,
  length,
  grown,
}: {
  surfaceRadius: number
  length: number
  grown: number
}) {
  const shaft = length * 0.62
  const tip = length - shaft
  return (
    <group position-x={surfaceRadius * 0.97} scale={Math.max(grown, 0.0001)}>
      <mesh position-x={shaft / 2} rotation-z={-Math.PI / 2}>
        <cylinderGeometry args={[length * 0.045, length * 0.045, shaft, 16]} />
        <meshBasicMaterial color={palette.brass} toneMapped={false} />
      </mesh>
      <mesh position-x={shaft + tip / 2} rotation-z={-Math.PI / 2}>
        <coneGeometry args={[length * 0.14, tip, 24]} />
        <meshBasicMaterial color={palette.brass} toneMapped={false} />
      </mesh>
    </group>
  )
}
