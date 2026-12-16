import { registry, type BodyId } from '@wonderframe/assets'
import { EPISODE_FORMAT } from '@wonderframe/core'
import { lens, motion } from '@wonderframe/style'
import { ease } from '../choreography/ease'
import { Shot } from '../choreography/shot'
import { Body } from '../components/models'
import { Label, Note, Title } from '../components/overlay'
import { SightLine, Starfield } from '../components/space'
import { StageCanvas } from '../components/stage-canvas'
import type { TrueScaleProps } from './props'
import { cueFrame, type SceneContext } from './scene-context'

const PULL_BACK_SECONDS = 2.6
const FRAME_FILL = 0.8
const BRAND = { name: 'Wonderframe', tagline: 'The world, one frame at a time.', lastSeconds: 2.4 }

const units = (id: BodyId, km: number) => (km * 1000) / registry[id].metresPerUnit

/** Pulls back until two bodies share the frame at their real sizes and distance. */
export function TrueScale({
  scene,
  primary,
  satellite,
  distanceKm,
  distanceLabel,
  term,
  note,
}: TrueScaleProps & { scene: SceneContext }) {
  const { frame, durationInFrames } = scene
  const { width, height, fps } = EPISODE_FORMAT
  const distance = units(primary, distanceKm)
  const middle = distance / 2
  const widthPerUnitDistance = 2 * Math.tan((lens.spaceFov / 2) * (Math.PI / 180)) * (width / height)
  const wideDistance = distance / FRAME_FILL / widthPerUnitDistance

  const close = new Shot({ position: [4, 8, 62], target: [4, -1, 0], fov: lens.spaceFov })
  const wide = new Shot({
    position: [middle, wideDistance * 0.1, wideDistance],
    target: [middle, -wideDistance * 0.025, 0],
    fov: lens.spaceFov,
  })
  const pulled = ease(frame, 6, PULL_BACK_SECONDS * fps, 'travel')
  const shot = close.towards(wide, pulled)
  const measured = ease(frame, PULL_BACK_SECONDS * fps - 12, PULL_BACK_SECONDS * fps + 12)

  const enter = motion.enterSeconds * fps
  const termAt = cueFrame(scene, 'term')
  const brandAt = durationInFrames - BRAND.lastSeconds * fps
  const termShown = ease(frame, termAt, termAt + enter) * (1 - ease(frame, brandAt - enter, brandAt))
  const brandShown = ease(frame, brandAt, brandAt + enter)

  const below = (x: number, gap: number) => {
    const point = shot.project([x, 0, 0])
    return { x: point.x, y: point.y + gap }
  }

  return (
    <>
      <StageCanvas width={width} height={height} shot={shot} light="sunlitSpace">
        <Starfield radius={4000} seed="true-scale" />
        <Body id={primary} rotation-y={2.2} />
        <Body id={satellite} position-x={distance} rotation-y={Math.PI} />
        <SightLine
          from={[units(primary, registry[primary].radiiKm.equatorial) * 1.3, 0, 0]}
          to={[distance - units(satellite, registry[satellite].radiiKm.equatorial) * 2.4, 0, 0]}
          thickness={0.35}
          colour="fog"
          opacity={0.55 * measured}
        />
      </StageCanvas>
      <Label at={below(0, 66)} shown={measured}>
        {registry[primary].name}
      </Label>
      <Label at={below(distance, 66)} shown={measured}>
        {registry[satellite].name}
      </Label>
      <Label at={below(middle, 44)} shown={measured}>
        {distanceLabel}
      </Label>
      <Title shown={termShown}>{term}</Title>
      <Title shown={brandShown} tagline={BRAND.tagline}>
        {BRAND.name}
      </Title>
      <Note>{note}</Note>
    </>
  )
}
