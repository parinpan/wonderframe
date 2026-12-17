import type { ActionSet } from './action-set'
import type { Catalogue } from './catalogue'
import { lookUp } from './names'
import type { SceneSpeechData } from './narration-track'
import type { MeasuredPlaces } from './places'
import { type Production, ProductionSchema, type Shot, type Words, WordsSchema } from './production'
import type { Cut, CutShot } from './scene-plan'
import { type CompilingContext, ShotCompiler } from './shot-compiler'
import type { Style } from './style'

/** Everything wrong with a production, at once. */
export class ProductionProblems extends Error {
  override readonly name = 'ProductionProblems'
  constructor(readonly problems: readonly string[]) {
    super(`this production cannot be made yet:\n  ${problems.join('\n  ')}`)
  }
}

/** Everything that is known about a film's timing and places, by shot or by line. */
export interface Measurements {
  readonly speech: Readonly<Record<string, SceneSpeechData>>
  /** By shot. Only shots in which something is followed need them. */
  readonly places?: Readonly<Record<string, MeasuredPlaces>>
}

/** Turns "what happens" into a cut: every shot resolved, timed and placed in the film. */
export class ProductionCompiler {
  constructor(
    private readonly catalogue: Catalogue,
    private readonly style: Style,
    private readonly actions: ActionSet,
    /** The same, loaded anew. Without it, what a verb remembers from one shot to the next goes unnoticed. */
    private readonly actionsAfresh: ActionSet = actions,
  ) {}

  /**
   * Works everything out twice, the second time with the last shot first and the last frame first, because a frame
   * must be the same however it came to be drawn.
   */
  compile(given: Production, givenWords: Words, measurements: Measurements): Cut {
    const production = ProductionSchema.parse(given)
    const words = WordsSchema.parse(givenWords)
    const cut = this.cut(production, words, measurements, false)
    const again = this.cut(production, words, measurements, true)
    const changed = cut.shots.flatMap((shot, index) => differences(shot, again.shots[index]))
    if (changed.length > 0) throw new ProductionProblems(changed)
    return cut
  }

  private cut(production: Production, words: Words, measurements: Measurements, isBackwards: boolean): Cut {
    const problems = new Set<string>()
    const maximumSeconds = production.maximumSeconds ?? this.style.pacing.maximumSeconds
    const actions = isBackwards ? this.actionsAfresh : this.actions
    const { catalogue, style } = this
    const report = (problem: string) => problems.add(problem)
    const shared = { catalogue, style, words, actions, isBackwards, maximumSeconds, report }

    for (const id of repeated(production.shots.map((shot) => shot.id))) report(`two shots are called "${id}"`)
    const inOrder = isBackwards ? production.shots.toReversed() : production.shots
    const compiled = inOrder.flatMap((shot) => compileShot(shot, measurements, shared) ?? [])
    const shots = oneAfterAnother(isBackwards ? compiled.toReversed() : compiled)

    const { fps } = style.format
    const durationInFrames = shots.reduce((sum, { scene }) => sum + scene.durationInFrames, 0)
    const seconds = durationInFrames / fps
    if (seconds > maximumSeconds) report(`runs ${seconds.toFixed(1)} s; the limit is ${maximumSeconds} s`)
    if (problems.size > 0) throw new ProductionProblems([...problems])
    return { id: production.id, fps, durationInFrames, shots }
  }
}

type LooseShot = Omit<CutShot, 'startFrame'>

function compileShot(
  shot: Shot,
  { speech, places = {} }: Measurements,
  shared: Omit<CompilingContext, 'places'>,
): LooseShot | undefined {
  const { id, say } = shot
  const spoken = say === undefined ? null : (lookUp(speech, say) ?? null)
  if (say !== undefined && !(lookUp(shared.words, say) && spoken)) {
    shared.report(`${id}: no words or timing for "${say}"`)
    return undefined
  }
  return new ShotCompiler(shot, spoken, { ...shared, places: lookUp(places, id) }).compile()
}

function oneAfterAnother(shots: readonly LooseShot[]): CutShot[] {
  let startFrame = 0
  return shots.map((shot) => {
    const placed = { ...shot, startFrame }
    startFrame += shot.scene.durationInFrames
    return placed
  })
}

/** What came out differently the second time, by name. */
function differences(shot: CutShot, again: CutShot | undefined): string[] {
  if (JSON.stringify(shot) === JSON.stringify(again)) return []
  const controls = Object.entries({ ...shot.scene.controls, camera: shot.scene.around }).flatMap(([alias, tracks]) =>
    Object.entries(tracks)
      .filter(([name, track]) => {
        const other = alias === 'camera' ? again?.scene.around : again?.scene.controls[alias]
        return JSON.stringify(track) !== JSON.stringify(other?.[name])
      })
      .map(([name]) => `${alias}.${name}`),
  )
  const what = controls.join(', ') || 'its timing'
  return [`${shot.scene.id}: ${what} came out differently the second time; a verb or curve may use only its frame`]
}

function repeated(names: readonly string[]): Set<string> {
  return new Set(names.filter((name, index) => names.indexOf(name) !== index))
}
