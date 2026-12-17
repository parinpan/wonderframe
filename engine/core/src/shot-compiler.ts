import { z } from 'zod'
import type { Action, Curve, Score, StagePen } from './action'
import { type ActionSet, dataOf, fillIn } from './action-set'
import { CAMERA, CAMERA_CONTROLS } from './camera-controls'
import { layOutCaptions } from './captions'
import type { Catalogue } from './catalogue'
import { ControlTracks } from './control-tracks'
import { FrameClock } from './frame-clock'
import { KeyedFrames } from './keyed-frames'
import { labelRoom } from './labels'
import type { Report } from './moment-track'
import { lookUp } from './names'
import { NarrationScript } from './narration-script'
import { SceneSpeech, type SceneSpeechData } from './narration-track'
import { OpenScore } from './open-score'
import { FollowedPlaces, type MeasuredPlaces } from './places'
import type { Beat, Shot, Words } from './production'
import type { Rectangle } from './rectangle'
import type { CutShot, PlacedLabel, ScenePlan, Track } from './scene-plan'
import { ShotCast, splitTarget } from './shot-cast'
import { StageTracks } from './stage-tracks'
import { pictureArea, type Style } from './style'

/** When one action happens. Both are worked out once for a beat, and a phrase's later steps shift both alike. */
interface Cued {
  /** The frame on which the word is heard. */
  readonly heard: number
  readonly early: number
}

/** How long a label appearing counts as something happening. */
const LABEL_ENTRANCE_FRAMES = 2
const FIRST_KEY = -1

/** Where a shot is compiled: what it draws on, the style it is made in, and where to report problems. */
export interface CompilingContext {
  readonly catalogue: Catalogue
  readonly style: Style
  readonly words: Words
  readonly actions: ActionSet
  readonly places: MeasuredPlaces | undefined
  /** Works out frames from the last to the first. The result may not differ. */
  readonly isBackwards: boolean
  /** The whole film may last this long, so one shot may too. */
  readonly maximumSeconds: number
  readonly report: Report
}

/** Turns one declared shot into a value for everything that moves, on every frame. The voice is the clock. */
export class ShotCompiler {
  private readonly clock: FrameClock
  private readonly cast: ShotCast
  private readonly controls: ControlTracks
  private readonly stage: StageTracks
  private readonly places: FollowedPlaces
  private readonly labels: PlacedLabel[] = []
  private readonly cues: ReadonlyMap<string, number>
  private readonly speechFrame: number
  private readonly report: Report

  constructor(
    private readonly shot: Shot,
    private readonly spoken: SceneSpeechData | null,
    private readonly context: CompilingContext,
  ) {
    const { catalogue, style, places } = context
    this.report = (problem) => context.report(`${shot.id}: ${problem}`)
    this.clock = new FrameClock(style.format.fps)
    this.cast = new ShotCast(shot, catalogue, this.report)
    const around = Object.entries(CAMERA_CONTROLS).map(([name, driver]) => ({ target: `${CAMERA}.${name}`, driver }))
    this.controls = new ControlTracks([...this.cast.controls, ...around], shot.begin ?? {}, this.report)
    this.stage = new StageTracks(shot.camera, this.cast, style.framings, this.report)
    this.places = new FollowedPlaces(places, this.report)
    this.speechFrame = this.clock.at(style.pacing.leadSeconds)
    this.cues = this.placeCues()
  }

  compile(): Omit<CutShot, 'startFrame'> {
    const { shot, spoken, speechFrame } = this
    const { style } = this.context
    this.cast.requireAnchor(this.cast.lead)
    for (const beat of shot.beats) this.play(beat)
    this.places.refuseChains()

    const scene = this.plan()
    return {
      scene,
      wanted: this.places.wanted(FIRST_KEY),
      labels: this.labels.map((label) => ({ ...label, endFrame: Math.min(label.endFrame, scene.durationInFrames) })),
      speech: spoken && { text: spoken.text, audioFile: spoken.audioFile, startFrame: speechFrame },
      captions: spoken && layOutCaptions(spoken, speechFrame / scene.fps, style),
      allow: shot.allow ?? [],
      activity: [
        ...this.controls.moments,
        ...this.stage.moments,
        ...this.labels.map(({ startFrame: frame }) => ({ frame, length: LABEL_ENTRANCE_FRAMES })),
      ],
    }
  }

  private plan(): ScenePlan {
    const { shot } = this
    const { style, isBackwards } = this.context
    const { fps, width, height } = style.format
    const durationInFrames = this.duration()
    const { lateFrames } = this.places
    const isGuess = this.places.wanted(FIRST_KEY) !== null
    const frames = new KeyedFrames(durationInFrames, { lateFrames, isBackwards, isGuess }, this.report)
    const { camera, attention } = this.stage.play(frames)
    const targets = [...camera, ...attention].map(({ on }) => on)
    const { [CAMERA]: around = {}, ...controls } = this.playControls(frames, durationInFrames)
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
      controls,
      around,
      camera,
      attention,
      elapsed: frames.elapsed(),
      watch: [...new Set([...targets, ...this.labels.map(({ target }) => target)])],
    }
  }

  /** By cast member, then control. The camera is listed only where something moves it. */
  private playControls(frames: KeyedFrames, durationInFrames: number): Record<string, Record<string, Track>> {
    const played: Record<string, Record<string, Track>> = {}
    for (const [target, values] of this.controls.play(frames, durationInFrames)) {
      const [alias, name] = splitTarget(target)
      if (alias === CAMERA && !this.controls.isMoved(target)) continue
      played[alias] = { ...played[alias], [name]: values }
    }
    return played
  }

  /** Long enough to hear every word, see every movement arrive, and read every label. */
  private duration(): number {
    const { tailSeconds, readingSeconds } = this.context.style.pacing
    const voiceEnd = this.spoken ? this.speechFrame + this.clock.at(new SceneSpeech(this.spoken).durationSeconds) : 0
    const asked = this.clock.at(this.shot.seconds ?? 0)
    const settled = Math.max(voiceEnd, this.controls.end, this.stage.end)
    const read = this.labels.map(({ startFrame }) => startFrame + this.clock.at(readingSeconds))
    const frames = Math.max(settled + this.clock.at(tailSeconds), asked, ...read)
    const { maximumSeconds } = this.context
    const most = this.clock.at(maximumSeconds)
    if (frames <= most) return frames
    this.report(`lasts ${(frames / this.clock.fps).toFixed(1)} s by itself; the limit is ${maximumSeconds} s`)
    return most
  }

  /** The picture area, less room for labels that sit above or below the subject. */
  private clearedArea(): Rectangle {
    const area = pictureArea(this.context.style)
    const above = this.roomOn('above')
    const below = this.roomOn('below')
    return { ...area, top: area.top + above, height: area.height - above - below }
  }

  private roomOn(side: PlacedLabel['side']): number {
    const labels = this.labels.filter((label) => label.side === side)
    return Math.max(0, ...labels.map(({ text }) => labelRoom(text, this.context.style.type.labels)))
  }

  private placeCues(): Map<string, number> {
    const cues = new Map([['start', 0]])
    const { say } = this.shot
    if (say === undefined || !this.spoken) return cues
    const script = new NarrationScript(lookUp(this.context.words, say) ?? '')
    const speech = new SceneSpeech(this.spoken)
    if (script.spokenText !== this.spoken.text) this.report(`the words for "${say}" changed after they were timed`)
    for (const { name, characterIndex } of script.cues) {
      cues.set(name, this.speechFrame + this.clock.at(speech.secondsAt(characterIndex)))
    }
    return cues
  }

  private play({ cue, plusSeconds = 0, actions }: Beat): void {
    const heard = this.frameOf(cue, plusSeconds)
    if (heard === undefined) return
    const early = Math.max(0, heard - this.clock.at(this.context.style.pacing.anticipationSeconds))
    this.stage.direct((stage) => {
      for (const action of actions) this.perform(action, { heard, early }, stage)
    })
  }

  private perform(action: Action, { heard, early }: Cued, stage: StagePen): void {
    const { actions } = this.context
    const data = this.dataIn(action)
    if (!data) return
    const phrase = actions.phrases.get(action.verb)
    if (phrase) {
      for (const { afterSeconds, action: next } of fillIn(phrase, data)) {
        // Counted in whole frames, as the movements are, so that one ends exactly where the next begins.
        const later = afterSeconds.reduce((frames, seconds) => frames + this.clock.pausing(seconds), 0)
        this.perform(next, { heard: heard + later, early: early + later }, stage)
      }
      return
    }
    const score = new OpenScore(action.verb, this.report)
    const { followed, moved } = score
    const play = actions.verbs.get(action.verb)?.play
    if (play) score.close(() => play(data, score.guard(this.scoreFrom({ heard, early }, stage, { followed, moved }))))
    this.places.note(followed, moved)
  }

  /** What an action says besides its verb, checked against what that verb needs. */
  private dataIn({ verb, ...given }: Action): Record<string, unknown> | undefined {
    const checked = dataOf(verb, this.context.actions)?.safeParse(given)
    if (checked?.success) return checked.data
    if (checked) this.report(`"${verb}" was not told properly:\n${z.prettifyError(checked.error)}`)
    else this.report(`nothing here offers the action "${verb}"`)
    return undefined
  }

  /** What one action sees and writes to. It notes what the action followed, and what it moved. */
  private scoreFrom(
    { heard, early }: Cued,
    stage: StagePen,
    { followed, moved }: { readonly followed: Set<string>; readonly moved: Set<string> },
  ): Score {
    const { pacing } = this.context.style
    return {
      fps: this.clock.fps,
      pacing,
      heard,
      early,
      frameOf: (cue, plusSeconds = 0) => this.frameOf(cue, plusSeconds) ?? 0,
      framesFor: (seconds) => this.clock.lasting(seconds),
      curve: (name) => this.curve(name),
      words: (key) => this.words(key),
      control: (target) => {
        moved.add(target)
        return this.controls.pen(target)
      },
      place: (target, lateFrames = 0) => {
        followed.add(target)
        this.cast.requireAnchor(target)
        return this.places.of(target, lateFrames)
      },
      label: (label) => {
        this.cast.requireAnchor(label.target)
        this.labels.push(label)
      },
      stage,
      report: this.report,
    }
  }

  private frameOf(cue: string, plusSeconds: number): number | undefined {
    const frame = this.cues.get(cue)
    if (frame !== undefined) return Math.max(0, frame + this.clock.at(plusSeconds))
    this.report(`no word is marked {${cue}} in "${this.shot.say ?? 'a shot that says nothing'}"`)
    return undefined
  }

  private curve(name: string): Curve {
    const curve = this.context.actions.curves.get(name)
    if (curve) return curve
    this.report(`there is no curve called "${name}" among those this film names; a verb may import its own`)
    return (share) => Math.max(0, Math.min(1, share))
  }

  private words(key: string): string {
    const text = lookUp(this.context.words, key)
    if (text) return text
    this.report(`no words called "${key}"`)
    return ''
  }
}
