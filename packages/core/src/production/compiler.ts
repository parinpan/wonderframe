import { NarrationScript } from '../narration-script'
import { SceneSpeech, type SceneSpeechData } from '../narration-track'
import type { Catalogue, Driver } from './catalogue'
import { labelRoom } from './labels'
import { ProductionSchema, WordsSchema, type Production, type Shot, type Words } from './production'
import { pictureArea, type Profile, type Rectangle } from './profile'

export interface DriverMove {
  readonly frame: number
  readonly length: number
  readonly from: number
  readonly to: number
  readonly ease: Driver['ease']
}
export interface DriverTrack {
  readonly start: number
  readonly moves: readonly DriverMove[]
}
interface ResolvedPart {
  readonly id: string
  readonly version: string
  readonly module: string
  readonly options: Readonly<Record<string, string>>
}

/** All Blender needs to play a shot. Whatever is in here is in the shot's cache key. */
export interface ScenePlan {
  readonly id: string
  readonly fps: number
  readonly durationInFrames: number
  readonly size: { readonly width: number; readonly height: number }
  readonly pictureArea: Rectangle
  readonly set: ResolvedPart
  readonly cast: Readonly<Record<string, ResolvedPart>>
  /** The anchor the room is lit for, so light stays put when the camera moves in. */
  readonly stageFor: string
  readonly drivers: Readonly<Record<string, Readonly<Record<string, DriverTrack>>>>
  readonly camera: readonly { readonly frame: number; readonly length: number; readonly on: string; readonly framing: string }[]
  readonly attention: readonly { readonly frame: number; readonly length: number; readonly on: string }[]
  /** Anchors the survey must measure. */
  readonly watch: readonly string[]
}

export interface PlacedLabel {
  readonly target: string
  readonly text: string
  readonly side: 'left' | 'right' | 'above' | 'below'
  readonly startFrame: number
  readonly endFrame: number
}

export interface CutShot {
  readonly startFrame: number
  readonly scene: ScenePlan
  readonly labels: readonly PlacedLabel[]
  readonly speech: SceneSpeechData
  readonly speechFrame: number
  readonly allow: NonNullable<Shot['allow']>
  /** Frames where something in the scene starts and stops changing. */
  readonly activity: readonly (readonly [start: number, end: number])[]
}

export interface Cut {
  readonly id: string
  readonly fps: number
  readonly durationInFrames: number
  readonly shots: readonly CutShot[]
}

/** Everything wrong with a production, at once. */
export class ProductionProblems extends Error {
  override readonly name = 'ProductionProblems'
  constructor(readonly problems: readonly string[]) {
    super(`this production cannot be made yet:\n  ${problems.join('\n  ')}`)
  }
}

const LOOSE_FRAMES = 2

/** Turns "what happens" into frames, control tracks and camera moves. The voice is the clock. */
export class ProductionCompiler {
  constructor(
    private readonly catalogue: Catalogue,
    private readonly profile: Profile,
  ) {}

  compile(given: Production, givenWords: Words, speech: Readonly<Record<string, SceneSpeechData>>): Cut {
    const production = ProductionSchema.parse(given)
    const words = WordsSchema.parse(givenWords)
    const problems: string[] = []
    if (JSON.stringify(production) !== JSON.stringify(JSON.parse(JSON.stringify(production)))) problems.push('a production must be plain data')
    const shots: CutShot[] = []
    let startFrame = 0
    for (const shot of production.shots) {
      const spoken = speech[shot.say]
      if (!words[shot.say] || !spoken) {
        problems.push(`${shot.id}: no words or timing for "${shot.say}"`)
        continue
      }
      const compiled = new ShotCompiler(shot, words, spoken, this.catalogue, this.profile, problems).compile(startFrame)
      shots.push(compiled)
      startFrame += compiled.scene.durationInFrames
    }
    const { fps } = this.profile.frame
    const limit = production.maximumSeconds ?? this.profile.length.maximumSeconds
    if (startFrame / fps > limit) problems.push(`runs ${(startFrame / fps).toFixed(1)} s; the limit is ${limit} s`)
    if (problems.length > 0) throw new ProductionProblems(problems)
    return { id: production.id, fps, durationInFrames: startFrame, shots }
  }
}

class ShotCompiler {
  private readonly speech: SceneSpeech
  private readonly cues: ReadonlyMap<string, number>
  private readonly tracks = new Map<string, { start: number; moves: DriverMove[] }>()
  private readonly labels: PlacedLabel[] = []
  private readonly camera: { frame: number; length: number; on: string; framing: string }[] = []
  private readonly attention: { frame: number; length: number; on: string }[] = []

  constructor(
    private readonly shot: Shot,
    private readonly words: Words,
    private readonly spoken: SceneSpeechData,
    private readonly catalogue: Catalogue,
    private readonly profile: Profile,
    private readonly problems: string[],
  ) {
    this.speech = new SceneSpeech(spoken)
    const script = new NarrationScript(words[shot.say] ?? '')
    if (script.spokenText !== spoken.text) this.problem(`the words for "${shot.say}" changed after they were timed`)
    const leadFrames = this.frames(profile.pacing.leadSeconds)
    this.cues = new Map([
      ['start', 0],
      ...script.cues.map(({ name, characterIndex }): [string, number] => [name, leadFrames + this.frames(this.speech.secondsAt(characterIndex))]),
    ])
  }

  compile(startFrame: number): CutShot {
    const { shot, profile } = this
    const { pacing, frame } = profile
    this.openTracks()
    this.camera.push({ frame: 0, length: 1, ...shot.camera })
    this.checkView(shot.camera.on, shot.camera.framing)
    for (const beat of shot.beats) this.playBeat(beat)
    if (this.attention[0]?.frame !== 0) this.attention.unshift({ frame: 0, length: 1, on: shot.camera.on })

    const moves = [...this.tracks.values()].flatMap(({ moves: list }) => list)
    const lastMove = Math.max(0, ...moves.map(({ frame: at, length }) => at + length))
    const speechFrame = this.frames(pacing.leadSeconds)
    const voiceEnd = speechFrame + this.frames(this.speech.durationSeconds)
    const durationInFrames = Math.max(voiceEnd, lastMove) + this.frames(pacing.tailSeconds)
    const firstMember = Object.keys(shot.cast)[0] ?? 'set'
    const drivers: Record<string, Record<string, DriverTrack>> = {}
    for (const [target, track] of this.tracks) {
      const [alias, driver] = split(target)
      drivers[alias] = { ...drivers[alias], [driver]: track }
    }
    const targets = [...this.camera.map(({ on }) => on), ...this.attention.map(({ on }) => on), ...this.labels.map(({ target }) => target)]
    const scene: ScenePlan = {
      id: shot.id,
      fps: frame.fps,
      durationInFrames,
      size: { width: frame.width, height: frame.height },
      pictureArea: this.clearedArea(),
      set: this.part('set', shot.set),
      cast: Object.fromEntries(Object.entries(shot.cast).map(([alias, part]) => [alias, this.part(alias, part)])),
      stageFor: `${firstMember}.whole`,
      drivers,
      camera: this.camera,
      attention: this.attention,
      watch: [...new Set(targets)],
    }
    this.checkTarget(scene.stageFor)
    return {
      startFrame,
      scene,
      labels: this.labels.map((label) => ({ ...label, endFrame: Math.min(label.endFrame, durationInFrames) })),
      speech: this.spoken,
      speechFrame,
      allow: shot.allow ?? [],
      activity: [
        ...moves.map(({ frame: at, length }) => [at, at + length] as const),
        ...this.camera.slice(1).map(({ frame: at, length }) => [at, at + length] as const),
        ...this.labels.map(({ startFrame: at }) => [at, at + LOOSE_FRAMES] as const),
      ],
    }
  }

  /** The picture area, less room for labels that sit above or below the subject. */
  private clearedArea(): Rectangle {
    const area = pictureArea(this.profile)
    const room = (side: PlacedLabel['side']) =>
      Math.max(0, ...this.labels.filter((label) => label.side === side).map(({ text }) => labelRoom(text, this.profile.type)))
    const [above, below] = [room('above'), room('below')]
    return { ...area, top: area.top + above, height: area.height - above - below }
  }

  private playBeat({ cue, plusSeconds = 0, actions }: Shot['beats'][number]): void {
    const { pacing } = this.profile
    const cueFrame = this.cues.get(cue)
    if (cueFrame === undefined) {
      this.problem(`no word is marked {${cue}} in "${this.shot.say}"`)
      return
    }
    const frame = Math.max(0, cueFrame + this.frames(plusSeconds))
    const early = Math.max(0, frame - this.frames(pacing.anticipationSeconds))
    for (const action of actions) {
      switch (action.verb) {
        case 'attend':
          this.checkTarget(action.target)
          this.attention.push({ frame: early, length: this.frames(pacing.attentionSeconds), on: action.target })
          break
        case 'camera':
          this.checkView(action.on, action.framing)
          this.camera.push({ frame: early, length: this.frames(action.seconds ?? pacing.cameraSeconds), on: action.on, framing: action.framing })
          this.attention.push({ frame: early, length: this.frames(action.seconds ?? pacing.cameraSeconds), on: action.on })
          break
        case 'run':
          this.move(action.target, action.to, early, action.seconds)
          break
        case 'reveal': {
          const [alias, anchor] = split(action.target)
          const way = this.resource(alias)?.reveals[anchor]?.[action.as]
          if (way) this.move(`${alias}.${way[0]}`, way[1], early, action.seconds)
          else this.problem(`"${action.target}" cannot be revealed as "${action.as}"`)
          break
        }
        case 'annotate': {
          this.checkTarget(action.target)
          const text = this.words[action.words]
          if (!text) this.problem(`no words called "${action.words}"`)
          else this.labels.push({ target: action.target, text, side: action.side, startFrame: frame, endFrame: frame + this.frames(action.seconds ?? pacing.labelSeconds) })
          break
        }
        default:
          action satisfies never
      }
    }
  }

  /** Every driver of every cast member, at rest or where `begin` puts it. */
  private openTracks(): void {
    for (const alias of Object.keys(this.shot.cast)) {
      for (const [name, driver] of Object.entries(this.resource(alias)?.drivers ?? {})) {
        const target = `${alias}.${name}`
        const position = this.shot.begin?.[target] ?? driver.start
        this.tracks.set(target, { start: this.position(target, driver, position), moves: [] })
      }
    }
    for (const target of Object.keys(this.shot.begin ?? {})) {
      if (!this.tracks.has(target)) this.problem(`"${target}" is not a control`)
    }
  }

  private move(target: string, to: string, frame: number, seconds?: number): void {
    const [alias, name] = split(target)
    const driver = this.resource(alias)?.drivers[name]
    const track = this.tracks.get(target)
    if (!driver || !track) {
      this.problem(`"${target}" is not a control`)
      return
    }
    const previous = track.moves.at(-1)
    if (previous && frame < previous.frame + previous.length) {
      this.problem(`"${target}" is told to move again before it has finished`)
    }
    track.moves.push({
      frame,
      length: this.frames(seconds ?? driver.seconds),
      from: previous?.to ?? track.start,
      to: this.position(target, driver, to),
      ease: driver.ease,
    })
  }

  private position(target: string, driver: Driver, name: string): number {
    const value = driver.positions[name]
    if (value === undefined) this.problem(`"${target}" has no position "${name}"; it has ${Object.keys(driver.positions).join(', ')}`)
    return value ?? 0
  }

  private part(alias: string, { id, options = {} }: Shot['set']): ResolvedPart {
    const resource = this.catalogue.find(id)
    if (!resource) {
      this.problem(`there is no "${id}" in the library`)
      return { id, version: '0.0.0', module: '', options }
    }
    for (const [name, value] of Object.entries(options)) {
      if (!resource.options[name]?.includes(value)) this.problem(`"${alias}" has no option ${name}=${value}`)
    }
    const defaults = Object.fromEntries(Object.entries(resource.options).map(([name, values]) => [name, values[0] ?? '']))
    return { id, version: resource.version, module: resource.module, options: { ...defaults, ...options } }
  }

  private resource(alias: string) {
    const part = alias === 'set' ? this.shot.set : this.shot.cast[alias]
    return part && this.catalogue.find(part.id)
  }

  private checkView(on: string, framing: string): void {
    this.checkTarget(on)
    if (!this.profile.framings.includes(framing)) this.problem(`the profile has no framing "${framing}"`)
  }

  private checkTarget(target: string): void {
    const [alias, anchor] = split(target)
    if (!this.resource(alias)?.anchors[anchor]) this.problem(`"${target}" is not an anchor`)
  }

  private problem(text: string): void {
    this.problems.push(`${this.shot.id}: ${text}`)
  }

  private frames(seconds: number): number {
    return Math.round(seconds * this.profile.frame.fps)
  }
}

function split(target: string): [alias: string, name: string] {
  const [alias = '', name = ''] = target.split('.')
  return [alias, name]
}
