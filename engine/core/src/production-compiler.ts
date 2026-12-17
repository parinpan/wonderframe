import type { ActionSet } from './action-set'
import type { Catalogue } from './catalogue'
import { lookUp } from './names'
import type { SceneSpeechData } from './narration-track'
import type { MeasuredPlaces } from './places'
import { type Production, ProductionSchema, type Words, WordsSchema } from './production'
import type { Cut, CutShot } from './scene-plan'
import { ShotCompiler } from './shot-compiler'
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
  ) {}

  /** Works everything out twice, in opposite orders, because a frame must be the same however it came to be drawn. */
  compile(given: Production, givenWords: Words, measurements: Measurements): Cut {
    const production = ProductionSchema.parse(given)
    const words = WordsSchema.parse(givenWords)
    const cut = this.cut(production, words, measurements, false)
    const again = this.cut(production, words, measurements, true)
    const changed = cut.shots.flatMap((shot, index) => differences(shot, again.shots[index]))
    if (changed.length > 0) throw new ProductionProblems(changed)
    return cut
  }

  private cut(production: Production, words: Words, { speech, places = {} }: Measurements, isBackwards: boolean): Cut {
    const { catalogue, style, actions } = this
    const problems: string[] = []
    const report = (problem: string) => problems.push(problem)

    for (const id of repeated(production.shots.map((shot) => shot.id))) report(`two shots are called "${id}"`)

    const maximumSeconds = production.maximumSeconds ?? style.pacing.maximumSeconds
    const shots: CutShot[] = []
    let durationInFrames = 0
    for (const shot of production.shots) {
      const spoken = shot.say === undefined ? null : (lookUp(speech, shot.say) ?? null)
      if (shot.say !== undefined && !(lookUp(words, shot.say) && spoken)) {
        report(`${shot.id}: no words or timing for "${shot.say}"`)
        continue
      }
      const context = { catalogue, style, words, actions, places: places[shot.id], isBackwards, maximumSeconds, report }
      const compiled = new ShotCompiler(shot, spoken, context).compile(durationInFrames)
      shots.push(compiled)
      durationInFrames += compiled.scene.durationInFrames
    }

    const { fps } = this.style.format
    const seconds = durationInFrames / fps
    if (seconds > maximumSeconds) report(`runs ${seconds.toFixed(1)} s; the limit is ${maximumSeconds} s`)
    if (problems.length > 0) throw new ProductionProblems(problems)
    return { id: production.id, fps, durationInFrames, shots }
  }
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
