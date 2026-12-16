import { registry, type BodyId } from '@wonderframe/assets'
import { EPISODE_FORMAT } from '@wonderframe/core'
import { lens, motion, palette } from '@wonderframe/style'
import { ease } from '../choreography/ease'
import { SatelliteOrbit } from '../choreography/satellite-orbit'
import { Shot } from '../choreography/shot'
import { Body } from '../components/models'
import { Heading, Label, Note, Readout, Viewfinder } from '../components/overlay'
import { FacingPointer, OrbitPath, SightLine, Starfield } from '../components/space'
import { StageCanvas } from '../components/stage-canvas'
import type { OrbitProps } from './props'
import { cueFrame, type SceneContext } from './scene-context'

/** On-screen orbit size. Bodies keep their true sizes; the gap between them does not. */
const ORBIT_DISTANCE = 19
const POINTER_LENGTH = 4.6
const ORBIT_SHOT = new Shot({ position: [10.8, 58.5, 79.5], target: [10.8, -1.4, 0], fov: lens.spaceFov })
const LABEL_GAP = 38
const FINDER = { x: 1370, y: 280, size: 440 }
const FINDER_DISTANCE = 19.5
const READOUT_GAP = 145
/** Seconds the motion takes to finish before the scene ends. */
const REST_SECONDS = 0.5

const meanRadius = (id: BodyId) => (registry[id].radiiKm.mean * 1000) / registry[id].metresPerUnit

/** A satellite circling a body, beside the view that body has of it. */
export function Orbit({
  scene,
  primary,
  satellite,
  spin,
  startDegrees,
  revolutions,
  heading,
  counter,
  note,
}: OrbitProps & { scene: SceneContext }) {
  const { frame, durationInFrames } = scene
  const { width, height, fps } = EPISODE_FORMAT
  const orbit = new SatelliteOrbit({ distance: ORBIT_DISTANCE, startDegrees, revolutions, spin })
  const progress = ease(frame, cueFrame(scene, 'depart'), durationInFrames - REST_SECONDS * fps, 'steady')
  const position = orbit.position(progress)
  const entered = ease(frame, 0, motion.enterSeconds * fps)
  const satelliteRadius = meanRadius(satellite)
  const primaryAt = ORBIT_SHOT.project([0, 0, 0])
  const satelliteAt = ORBIT_SHOT.project(position)
  // The label sits on the satellite's outer side, clear of the pointer. Without spin
  // the pointer never turns, so the label stays where it was at the start.
  const labelAnchor = ORBIT_SHOT.project(orbit.position(spin === 'none' ? 0 : progress))
  const outward = Math.atan2(labelAnchor.y - primaryAt.y, labelAnchor.x - primaryAt.x)
  const labelReach = ORBIT_SHOT.pixelsFor(satelliteRadius, position) + LABEL_GAP

  return (
    <>
      <StageCanvas width={width} height={height} shot={ORBIT_SHOT} light="sunlitSpace">
        <Starfield radius={400} seed="orbit" />
        <Body id={primary} rotation-y={2.2} />
        <OrbitPath radius={ORBIT_DISTANCE} thickness={0.06} />
        <SightLine from={[0, 0, 0]} to={position} thickness={0.05} colour="fog" opacity={0.55} />
        <group position={[...position]} rotation-y={orbit.yaw(progress)}>
          <Body id={satellite} />
          <FacingPointer surfaceRadius={satelliteRadius} length={POINTER_LENGTH} grown={scene.continuesShot ? 1 : entered} />
        </group>
      </StageCanvas>

      <Label
        at={{ x: primaryAt.x, y: primaryAt.y + ORBIT_SHOT.pixelsFor(meanRadius(primary), [0, 0, 0]) + LABEL_GAP }}
      >
        {registry[primary].name}
      </Label>
      <Label
        at={{
          x: satelliteAt.x + Math.cos(outward) * (labelReach + 22),
          y: satelliteAt.y + Math.sin(outward) * labelReach,
        }}
      >
        {registry[satellite].name}
      </Label>

      <Viewfinder {...FINDER} caption={`Seen from ${registry[primary].name}`}>
        <StageCanvas
          width={FINDER.size}
          height={FINDER.size}
          shot={new Shot({ position: [0, 0, FINDER_DISTANCE], target: [0, 0, 0], fov: lens.portraitFov })}
          light="fullFace"
        >
          <group rotation-y={-Math.PI / 2 + orbit.facingOffset(progress)}>
            <Body id={satellite} />
            <mesh position-x={satelliteRadius * 1.02}>
              <sphereGeometry args={[0.1, 24, 16]} />
              <meshBasicMaterial color={palette.brass} toneMapped={false} />
            </mesh>
          </group>
        </StageCanvas>
      </Viewfinder>

      {counter && (
        <Readout x={FINDER.x + FINDER.size / 2} y={FINDER.y + FINDER.size + READOUT_GAP} shown={entered}>
          {(counter.to * progress).toFixed(1)} {counter.unit}
        </Readout>
      )}
      <Heading shown={entered}>{heading}</Heading>
      <Note>{note}</Note>
    </>
  )
}
