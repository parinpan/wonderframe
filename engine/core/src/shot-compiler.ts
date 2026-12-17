import { z } from 'zod'
import type { Action, Curve, Score } from './action'
import { layOutCaptions } from './captions'
import { ControlTracks } from './control-tracks'
import type { CutShot, LabelRequest, LayerPlan, Mask, PlacedTitle, Track } from './cut'
import { FrameClock } from './frame-clock'
import { KeyedFrames } from './keyed-frames'
import { labelRoom } from './labels'
import { dataOf, fillIn, type Loaded } from './loaded'
import type { Report } from './moment-track'
import { lookUp } from './names'
import { NarrationScript } from './narration-script'
import { SceneSpeech, type SceneSpeechData } from './narration-track'
import { OpenScore } from './open-score'
import { type Followed, FollowedPlaces, type MeasuredPlaces } from './places'
import type { Beat, Layer, Shot, Words } from './production'
import { commonPart, type Rectangle } from './rectangle'
import { type LayerContext, opacityOf, type PlacedLayer, ShotLayers } from './shot-layers'
import { pictureArea, type StylePart } from './style'

/** When one action happens. Both are worked out once for a beat, and a phrase's later steps shift both alike. */
interface Cued {
  /** The frame on which the word is heard. */
  readonly heard: number
  readonly early: number
}

/** How long words appearing count as something happening. */
const WORDS_ENTRANCE_FRAMES = 2
const FIRST_KEY = -1

/** Where a shot is compiled: what it draws on, the style it is made in, and where to report problems. */
export interface CompilingContext extends LayerContext {
  readonly words: Words
  readonly loaded: Loaded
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
  private readonly layers: ShotLayers
  private readonly controls: ControlTracks
  private readonly places: FollowedPlaces
  private readonly labels: LabelRequest[] = []
  private readonly titles: PlacedTitle[] = []
  private readonly cues: ReadonlyMap<string, number>
  private readonly speechFrame: number
  private readonly report: Report

  constructor(
    private readonly shot: Shot,
    private readonly spoken: SceneSpeechData | null,
    private readonly context: CompilingContext,
  ) {
    const { style, places } = context
    this.report = (problem) => context.report(`${shot.id}: ${problem}`)
    this.clock = new FrameClock(style.format.fps)
    this.layers = new ShotLayers(shot, context, this.report)
    this.controls = new ControlTracks(this.layers.controls, shot.begin ?? {}, this.report, context.assume)
    this.places = new FollowedPlaces(places, this.report)
    this.speechFrame = this.clock.at(style.pacing.leadSeconds)
    this.cues = this.placeCues()
  }

  compile(): Omit<CutShot, 'startFrame'> {
    const { shot, spoken, speechFrame } = this
    const { style } = this.context
    const { fps } = style.format
    for (const [index, beat] of shot.beats.entries()) this.play(beat, index)
    this.requireStyle()
    this.places.refuseChains((member) => this.layers.having(member)?.open.under?.(member) ?? [])

    const happenings = this.layers.all.flatMap(({ open }) => open.happenings?.() ?? [])
    const durationInFrames = this.duration()
    const layers = this.finish(durationInFrames)
    const within = <Words extends { readonly endFrame: number }>(words: Words) => ({
      ...words,
      endFrame: Math.min(words.endFrame, durationInFrames),
    })
    const layerOf = (target: string) => this.layers.having(target)?.name ?? ''
    return {
      id: shot.id,
      durationInFrames,
      fps,
      layers,
      wanted: this.places.wanted(FIRST_KEY, layerOf),
      labels: this.labels.map((label) => ({ ...within(label), layer: layerOf(label.target) })),
      titles: this.titles.map(within),
      speech: spoken && { text: spoken.text, audioFile: spoken.audioFile, startFrame: speechFrame },
      captions: spoken && layOutCaptions(spoken, speechFrame / fps, style),
      allow: shot.allow ?? [],
      activity: [
        ...this.controls.moments,
        ...happenings,
        ...this.written.map(({ startFrame }) => ({ frame: startFrame, length: WORDS_ENTRANCE_FRAMES })),
      ],
    }
  }

  /** Names what this shot needs of its profile and does not get. The same gap in many shots is one problem. */
  private requireStyle(): void {
    const { style, report } = this.context
    const needed: StylePart[] = ['colour', 'standards']
    if (this.spoken) needed.push('speech', 'type.captions')
    if (this.labels.length > 0) needed.push('type.labels')
    if (this.titles.length > 0) needed.push('type.titles')
    for (const part of needed.filter((each) => style.unstated.includes(each))) {
      report(`the profile "${style.id}" says nothing about ${part}, which this film needs`)
    }
  }

  private get written(): readonly { readonly startFrame: number }[] {
    return [...this.labels, ...this.titles]
  }

  private finish(durationInFrames: number): LayerPlan[] {
    const { lateFrames, isUnmeasured: isGuess } = this.places
    const { isBackwards } = this.context
    const frames = new KeyedFrames(durationInFrames, { lateFrames, isBackwards, isGuess }, this.report)
    const tracks = this.controls.play(frames, durationInFrames)
    const track = (target: string): Track => tracks.get(target) ?? []
    return this.layers.all.map((placed) => {
      const { name, layer, area, open } = placed
      return {
        name,
        kind: layer.kind,
        renderer: layer.renderer ?? null,
        area,
        mask: this.maskOf(layer, area),
        opacity: track(opacityOf(name))
          .slice(-frames.first, durationInFrames - frames.first)
          .map((value) => Math.max(0, Math.min(1, value))),
        content: open.finish({
          frames,
          durationInFrames,
          clear: () => this.clearPartOf(placed),
          labelled: this.labelsOn(placed).map(({ target }) => target),
          track,
          isMoved: (target) => this.controls.isMoved(target),
        }),
      }
    })
  }

  private maskOf({ mask }: Layer, { width, height }: Rectangle): Mask | null {
    if (!mask) return null
    if ('picture' in mask) return { picture: lookUp(this.context.files, mask.picture)?.path ?? '' }
    if (mask.shape === 'ellipse') return mask
    return { shape: mask.shape, cornerPx: Math.round(mask.corner * Math.min(width, height)) }
  }

  /** Long enough to hear every word, see every movement arrive, and read everything written. */
  private duration(): number {
    const { tailSeconds, readingSeconds } = this.context.style.pacing
    const voiceEnd = this.spoken ? this.speechFrame + this.clock.at(new SceneSpeech(this.spoken).durationSeconds) : 0
    const asked = this.clock.at(this.shot.seconds ?? 0)
    const settled = Math.max(voiceEnd, this.controls.end, ...this.layers.all.map(({ open }) => open.end?.() ?? 0))
    const read = this.written.map(({ startFrame }) => startFrame + this.clock.at(readingSeconds))
    const frames = Math.max(settled + this.clock.at(tailSeconds), asked, ...read)
    const { maximumSeconds } = this.context
    const most = this.clock.at(maximumSeconds)
    if (frames <= most) return frames
    this.report(`lasts ${(frames / this.clock.fps).toFixed(1)} s by itself; the limit is ${maximumSeconds} s`)
    return most
  }

  private labelsOn({ name }: PlacedLayer): LabelRequest[] {
    return this.labels.filter(({ target }) => this.layers.having(target)?.name === name)
  }

  /** The part of a layer that captions leave free, less room for labels above or below what it shows. */
  private clearPartOf(placed: PlacedLayer): Rectangle {
    const { left, top, width, height } = placed.area
    const picture = pictureArea(this.context.style)
    const labels = this.labelsOn(placed)
    const above = this.roomFor(labels, 'above')
    const below = this.roomFor(labels, 'below')
    const free = { ...picture, top: picture.top + above, height: picture.height - above - below }
    const clear = commonPart(free, placed.area)
    if (clear) return { ...clear, left: clear.left - left, top: clear.top - top }
    this.report(`the layer "${placed.name}" lies wholly under the captions, or outside the safe area`)
    return { left: 0, top: 0, width, height }
  }

  private roomFor(labels: readonly LabelRequest[], side: LabelRequest['side']): number {
    const here = labels.filter((label) => label.side === side)
    return Math.max(0, ...here.map(({ text }) => labelRoom(text, this.context.style.type.labels)))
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

  private play({ cue, plusSeconds = 0, actions }: Beat, beat: number): void {
    const heard = this.frameOf(cue, plusSeconds)
    if (heard === undefined) return
    const early = Math.max(0, heard - this.clock.at(this.context.style.pacing.anticipationSeconds))
    const pens = new Map<string, object | undefined>()
    const penOf = (kind: string, target: string) => {
      const owner = this.layers.having(target)
      if (owner?.layer.kind !== kind) {
        this.report(`"${target}" is not on a layer of the kind "${kind}"`)
        return undefined
      }
      const pen = pens.get(owner.name) ?? owner.open.pen?.(beat)
      pens.set(owner.name, pen)
      return pen
    }
    for (const action of actions) this.perform(action, { heard, early }, penOf)
  }

  private perform(action: Action, { heard, early }: Cued, penOf: Score['penOf']): void {
    const { loaded } = this.context
    const data = this.dataIn(action)
    if (!data) return
    const phrase = loaded.phrases.get(action.verb)
    if (phrase) {
      for (const { afterSeconds, action: next } of fillIn(phrase, data)) {
        // Counted in whole frames, as the movements are, so that one ends exactly where the next begins.
        const later = afterSeconds.reduce((frames, seconds) => frames + this.clock.pausing(seconds), 0)
        this.perform(next, { heard: heard + later, early: early + later }, penOf)
      }
      return
    }
    const score = new OpenScore(action.verb, this.report)
    const { followed, moved } = score
    const play = loaded.verbs.get(action.verb)?.play
    if (play) score.close(() => play(data, score.guard(this.scoreFrom({ heard, early }, penOf, { followed, moved }))))
    this.places.note(followed, moved)
  }

  /** What an action says besides its verb, checked against what that verb needs. */
  private dataIn({ verb, ...given }: Action): Record<string, unknown> | undefined {
    const checked = dataOf(verb, this.context.loaded)?.safeParse(given)
    if (checked?.success) return checked.data
    if (checked) this.report(`"${verb}" was not told properly:\n${z.prettifyError(checked.error)}`)
    else this.report(`nothing here offers the action "${verb}"`)
    return undefined
  }

  /** What one action sees and writes to. It notes what the action followed, and what it moved. */
  private scoreFrom(
    { heard, early }: Cued,
    penOf: Score['penOf'],
    { followed, moved }: { readonly followed: Followed[]; readonly moved: Set<string> },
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
      place: (target, { lateFrames = 0, seenFrom } = {}) => {
        followed.push({ target, seenFrom })
        this.layers.requirePart(target)
        if (seenFrom !== undefined) this.layers.requireTogether(target, seenFrom)
        return this.places.of(target, { lateFrames, seenFrom })
      },
      label: (label) => {
        this.layers.requirePart(label.target)
        this.labels.push(label)
      },
      write: (title) => {
        this.titles.push(title)
      },
      penOf,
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
    const curve = this.context.loaded.curves.get(name)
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
