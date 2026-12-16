import { lens, palette } from '@wonderframe/style'
import { EPISODE_FORMAT } from '@wonderframe/core'
import { registry } from '@wonderframe/assets'
import { ease } from '../choreography/ease'
import { Shot } from '../choreography/shot'
import { Character, Body } from '../components/models'
import { Note } from '../components/overlay'
import { Starfield } from '../components/space'
import { StageCanvas } from '../components/stage-canvas'
import type { SurfaceViewProps } from './props'
import { cueFrame, type SceneContext } from './scene-context'

const HILL_RADIUS = 16
const BODY_APPARENT_RADIUS = 1.5
const BODY_POSITION = [2.3, 2.15, -5] as const
const CAMERA_START = new Shot({ position: [0.2, 1.1, 8], target: [0.1, 0.95, 0], fov: lens.groundFov })
const CAMERA_END = new Shot({ position: [0.35, 1, 7.5], target: [0.35, 1.08, 0], fov: lens.groundFov })
/** Turns 0° longitude from +X towards the camera. */
const NEAR_SIDE_TO_CAMERA = -Math.PI / 2

/** A character on a hillside, looking up at a body in the sky. */
export function SurfaceView({ scene, body, character, note }: SurfaceViewProps & { scene: SceneContext }) {
  const { frame } = scene
  const reveal = cueFrame(scene, 'reveal')
  const shot = CAMERA_START.towards(CAMERA_END, ease(frame, 0, scene.durationInFrames, 'travel'))
  const risen = ease(frame, reveal - 24, reveal + 30)
  const radius = (registry[body].radiiKm.mean * 1000) / registry[body].metresPerUnit
  const [x, y, z] = BODY_POSITION
  const [cameraX, cameraY, cameraZ] = shot.framing.position

  return (
    <>
      <StageCanvas
        width={EPISODE_FORMAT.width}
        height={EPISODE_FORMAT.height}
        shot={shot}
        light="moonlitGround"
        shadowRadius={4}
      >
        <Starfield radius={60} seed="hillside" />
        <group
          position={[x, y - (1 - risen) * 0.7, z]}
          rotation={[-Math.atan2(cameraY - y, cameraZ - z), Math.atan2(cameraX - x, cameraZ - z), 0]}
          scale={(BODY_APPARENT_RADIUS / radius) * (0.94 + 0.06 * risen)}
        >
          <Body id={body} rotation-y={NEAR_SIDE_TO_CAMERA} />
        </group>
        <mesh position={[-1.5, -HILL_RADIUS, -1]} receiveShadow>
          <sphereGeometry args={[HILL_RADIUS, 160, 80]} />
          <meshStandardMaterial color={palette.dusk} roughness={1} />
        </mesh>
        <Character
          id={character}
          performance={scene.performance}
          frame={frame}
          position={[-1.35, -0.04, 0.4]}
          rotation-y={0.62}
          scale={1.35}
        />
      </StageCanvas>
      <Note>{note}</Note>
    </>
  )
}
