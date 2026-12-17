import { layOutCaptions } from './captions'
import type { Catalogue } from './catalogue'
import { ControlTracks } from './control-tracks'
import { settle } from './curves'
import { FrameClock } from './frame-clock'
import { KeyedFrames } from './keyed-frames'
import { labelRoom } from './labels'
import { MomentTrack, type Report } from './moment-track'
import { NarrationScript } from './narration-script'
import { SceneSpeech, type SceneSpeechData } from './narration-track'
import type { Action, Beat, Shot, Words } from './production'
import type { Rectangle } from './rectangle'
import type { AttentionMoment, CameraMove, CutShot, Moment, PlacedLabel, ScenePlan, Travelling } from './scene-plan'
import { ShotCast } from './shot-cast'
import { pictureArea, type Style } from './style'

/** How long a label appearing counts as something happening. */
const LABEL_ENTRANCE_FRAMES = 2

type ActionOf<Verb extends Action['verb']> = Extract<Action, { verb: Verb }>

/** When a beat's actions begin. Movement starts a little early, so it is under way when its word is heard. */
interface BeatTiming {
  readonly onWord: number
  readonly early: number
}

/** Where a shot is compiled: the resources it draws on, the style it is made in, and where to report problems. */
export interface CompilingContext {
  readonly catalogue: Catalogue
  readonly style: Style
  readonly words: Words
  readonly report: Report
}

/** Turns one declared shot into a value for everything that moves, on every frame. The voice is the clock. */
export class ShotCompiler {
  private readonly style: Style
  private readonly words: Words
  private readonly report: Report
  private readonly clock: FrameClock
  private readonly cast: ShotCast
  private readonly controls: ControlTracks
  private readonly camera: MomentTrack<CameraMove>
  private readonly attention: MomentTrack<AttentionMoment>
  private readonly labels: PlacedLabel[] = []
  private readonly cues: ReadonlyMap<string, number>
  private readonly speechFrame: number

  constructor(
    private readonly shot: Shot,
    private readonly spoken: SceneSpeechData | null,
    { catalogue, style, words, report }: CompilingContext,
  ) {
    this.style = style
    this.words = words
    this.report = (problem) => report(`${shot.id}: ${problem}`)
    this.clock = new FrameClock(style.format.fps)
    this.cast = new ShotCast(shot, catalogue, this.report)
    this.controls = new ControlTracks(this.cast, shot.begin ?? {}, this.clock, this.report)
    this.camera = new MomentTrack('the camera', this.report)
    this.attention = new MomentTrack('attention', this.report)
    this.speechFrame = this.clock.at(style.pacing.leadSeconds)
    this.cues = this.placeCues()
  }

  compile(startFrame: number): CutShot {
    const { shot, spoken, speechFrame } = this
    this.travel({ frame: 0, length: 1, ...shot.camera })
    this.cast.requireAnchor(this.cast.lead)
    for (const beat of shot.beats) this.play(beat)

    const scene = this.plan()
    return {
      startFrame,
      scene,
      labels: this.labels.map((label) => ({ ...label, endFrame: Math.min(label.endFrame, scene.durationInFrames) })),
      speech: spoken && { text: spoken.text, audioFile: spoken.audioFile, startFrame: speechFrame },
      captions: spoken && layOutCaptions(spoken, speechFrame / scene.fps, this.style),
      allow: shot.allow ?? [],
      activity: [
        ...this.controls.moves,
        ...this.camera.all.slice(1),
        ...this.labels.map(({ startFrame: frame }) => ({ frame, length: LABEL_ENTRANCE_FRAMES })),
      ],
    }
  }

  private plan(): ScenePlan {
    const { shot, style, camera } = this
    const { fps, width, height } = style.format
    const attention = this.attentionFromTheStart()
    const targets = [...camera.all, ...attention].map(({ on }) => on)
    const durationInFrames = this.duration()
    const frames = new KeyedFrames(durationInFrames)
    const travelling = <M extends Moment>(moment: M, index: number): Travelling<M> => ({
      ...moment,
      progress: index === 0 ? frames.track(() => 1) : frames.progress(moment, settle),
    })
    return {
      id: shot.id,
      fps,
      durationInFrames,
      size: { width, height },
      pictureArea: this.clearedArea(),
      set: this.cast.resolveSet(),
      cast: this.cast.resolveMembers(),
      stageFor: this.cast.lead,
      firstKey: frames.first,
      controls: this.controls.play(frames),
      camera: camera.all.map(travelling),
      attention: attention.map(travelling),
      elapsed: frames.elapsed(),
      watch: [...new Set([...targets, ...this.labels.map(({ target }) => target)])],
    }
  }

  /** Long enough to hear every word, see every movement arrive, and read every label. */
  private duration(): number {
    const { tailSeconds, readingSeconds } = this.style.pacing
    const voiceEnd = this.spoken ? this.speechFrame + this.clock.at(new SceneSpeech(this.spoken).durationSeconds) : 0
    const asked = this.clock.at(this.shot.seconds ?? 0)
    const settled = Math.max(voiceEnd, this.controls.end, this.camera.end, this.attention.end)
    const read = this.labels.map(({ startFrame }) => startFrame + this.clock.at(readingSeconds))
    return Math.max(settled + this.clock.at(tailSeconds), asked, ...read)
  }

  /** Until told otherwise, the viewer looks where the camera does. */
  private attentionFromTheStart(): readonly AttentionMoment[] {
    const moments = this.attention.all
    if (moments[0]?.frame === 0) return moments
    return [{ frame: 0, length: 1, on: this.shot.camera.on }, ...moments]
  }

  /** The picture area, less room for labels that sit above or below the subject. */
  private clearedArea(): Rectangle {
    const area = pictureArea(this.style)
    const above = this.roomOn('above')
    const below = this.roomOn('below')
    return { ...area, top: area.top + above, height: area.height - above - below }
  }

  private roomOn(side: PlacedLabel['side']): number {
    const labels = this.labels.filter((label) => label.side === side)
    return Math.max(0, ...labels.map(({ text }) => labelRoom(text, this.style.type.labels)))
  }

  private placeCues(): Map<string, number> {
    const cues = new Map([['start', 0]])
    const { say } = this.shot
    if (say === undefined || !this.spoken) return cues
    const script = new NarrationScript(this.words[say] ?? '')
    const speech = new SceneSpeech(this.spoken)
    if (script.spokenText !== this.spoken.text) this.report(`the words for "${say}" changed after they were timed`)
    for (const { name, characterIndex } of script.cues) {
      cues.set(name, this.speechFrame + this.clock.at(speech.secondsAt(characterIndex)))
    }
    return cues
  }

  private play({ cue, plusSeconds = 0, actions }: Beat): void {
    const cueFrame = this.cues.get(cue)
    if (cueFrame === undefined) {
      this.report(`no word is marked {${cue}} in "${this.shot.say ?? 'a shot that says nothing'}"`)
      return
    }
    const onWord = Math.max(0, cueFrame + this.clock.at(plusSeconds))
    const early = Math.max(0, onWord - this.clock.at(this.style.pacing.anticipationSeconds))
    const isEyeDirected = actions.some(({ verb }) => verb === 'attend')
    for (const action of actions) this.perform(action, { onWord, early }, isEyeDirected)
  }

  private perform(action: Action, timing: BeatTiming, isEyeDirected: boolean): void {
    switch (action.verb) {
      case 'attend':
        this.attend(action, timing)
        break
      case 'camera':
        this.moveCamera(action, timing, isEyeDirected)
        break
      case 'run':
        this.controls.move({ ...action, frame: timing.early, seconds: action.seconds })
        break
      case 'reveal':
        this.reveal(action, timing)
        break
      case 'annotate':
        this.annotate(action, timing)
        break
      default:
        action satisfies never
    }
  }

  private attend({ target }: ActionOf<'attend'>, { early }: BeatTiming): void {
    this.cast.requireAnchor(target)
    const length = this.clock.lasting(this.style.pacing.attentionSeconds)
    this.attention.add({ frame: early, length, on: target })
  }

  /** The eye travels with the camera, unless the same beat sends it somewhere else. */
  private moveCamera(
    { on, framing, seconds }: ActionOf<'camera'>,
    { early }: BeatTiming,
    isEyeDirected: boolean,
  ): void {
    const length = this.clock.lasting(seconds ?? this.style.pacing.cameraSeconds)
    this.travel({ frame: early, length, on, framing })
    if (!isEyeDirected) this.attention.add({ frame: early, length, on })
  }

  private reveal({ target, as, seconds }: ActionOf<'reveal'>, { early }: BeatTiming): void {
    const way = this.cast.wayToReveal(target, as)
    if (way) this.controls.move({ ...way, frame: early, seconds })
  }

  private annotate({ target, words, side, seconds }: ActionOf<'annotate'>, { onWord }: BeatTiming): void {
    this.cast.requireAnchor(target)
    const text = this.words[words]
    if (!text) {
      this.report(`no words called "${words}"`)
      return
    }
    const endFrame = onWord + this.clock.lasting(seconds ?? this.style.pacing.labelSeconds)
    this.labels.push({ target, text, side, startFrame: onWord, endFrame })
  }

  private travel(move: CameraMove): void {
    this.cast.requireAnchor(move.on)
    if (!this.style.framings.includes(move.framing)) this.report(`the profile has no framing "${move.framing}"`)
    this.camera.add(move)
  }
}
