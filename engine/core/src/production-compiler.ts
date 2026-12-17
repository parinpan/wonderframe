import type { Cut, CutShot } from './cut'
import type { GivenFile } from './layer-kind'
import type { Loaded } from './loaded'
import { lookUp } from './names'
import type { SceneSpeechData } from './narration-track'
import type { MeasuredPlaces } from './places'
import { type Production, ProductionSchema, type Shot, type Words, WordsSchema } from './production'
import type { Catalogue } from './resource'
import type { Assumption } from './shared-default'
import { type CompilingContext, ShotCompiler } from './shot-compiler'
import type { Style } from './style'

/** Everything wrong with a production, at once. */
export class ProductionProblems extends Error {
  override readonly name = 'ProductionProblems'
  constructor(readonly problems: readonly string[]) {
    super(`this production cannot be made yet:\n  ${problems.join('\n  ')}`)
  }
}

/** Everything a film is worked out from besides what it says, read or measured beforehand. */
export interface Given {
  /** By line. */
  readonly speech: Readonly<Record<string, SceneSpeechData>>
  /** The film's own files, by the path that the film gives. */
  readonly files?: Readonly<Record<string, GivenFile>>
  /** By shot. Only shots in which something is followed need them. */
  readonly places?: Readonly<Record<string, MeasuredPlaces>>
}

/** A cut, which may be shown only if nothing is wrong with it. */
export interface Attempt {
  readonly cut: Cut
  readonly problems: readonly string[]
}

/** Turns "what happens" into a cut: every shot resolved, timed and placed in the film. */
export class ProductionCompiler {
  constructor(
    private readonly catalogue: Catalogue,
    private readonly style: Style,
    private readonly loaded: Loaded,
    /** The same, loaded anew. Without it, what a verb remembers from one shot to the next goes unnoticed. */
    private readonly loadedAfresh: Loaded = loaded,
  ) {}

  /**
   * Works everything out twice, the second time with the last shot first and the last frame first, because a frame
   * must be the same however it came to be drawn.
   */
  compile(declared: Production, declaredWords: Words, given: Given): Cut {
    const { cut, problems } = this.attempt(declared, declaredWords, given)
    if (problems.length > 0) throw new ProductionProblems(problems)
    return cut
  }

  /** The same for someone who has more to check, and wants to name everything that is wrong at once. */
  attempt(declared: Production, declaredWords: Words, given: Given): Attempt {
    const production = ProductionSchema.parse(declared)
    const words = WordsSchema.parse(declaredWords)
    const first = this.cut(production, words, given, false)
    if (first.problems.length > 0) return first
    const again = this.cut(production, words, given, true)
    const changed = first.cut.shots.flatMap((shot, index) => differences(shot, again.cut.shots[index]))
    return { cut: first.cut, problems: [...again.problems, ...changed] }
  }

  private cut(production: Production, words: Words, given: Given, isBackwards: boolean): Attempt {
    const problems = new Set<string>()
    const assumed = new Map<string, Assumption>()
    const maximumSeconds = production.maximumSeconds ?? this.style.pacing.maximumSeconds
    const loaded = isBackwards ? this.loadedAfresh : this.loaded
    const { files = {} } = given
    const { catalogue, style } = this
    const report = (problem: string) => problems.add(problem)
    // Two shots may lean on defaults that sound the same and belong to different things, of which one is not approved.
    const assume = (assumption: Assumption) =>
      assumed.set(JSON.stringify([assumption.what, assumption.approved]), assumption)
    const shared = { catalogue, style, words, loaded, files, isBackwards, maximumSeconds, report, assume }

    for (const id of repeated(production.shots.map((shot) => shot.id))) report(`two shots are called "${id}"`)
    const inOrder = isBackwards ? production.shots.toReversed() : production.shots
    const compiled = inOrder.flatMap((shot) => compileShot(shot, given, shared) ?? [])
    const shots = oneAfterAnother(isBackwards ? compiled.toReversed() : compiled)

    const { fps } = style.format
    const durationInFrames = shots.reduce((sum, shot) => sum + shot.durationInFrames, 0)
    const seconds = durationInFrames / fps
    if (seconds > maximumSeconds) report(`runs ${seconds.toFixed(1)} s; the limit is ${maximumSeconds} s`)
    return {
      cut: { id: production.id, fps, durationInFrames, shots, assumed: inOrderOf([...assumed.values()]) },
      problems: [...problems],
    }
  }
}

type LooseShot = Omit<CutShot, 'startFrame'>

function compileShot(
  shot: Shot,
  { speech, places = {} }: Given,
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
    startFrame += shot.durationInFrames
    return placed
  })
}

/** What came out differently the second time, by name. */
function differences(shot: CutShot, again: CutShot | undefined): string[] {
  const names = differing(shot, again, [])
  if (names.length === 0) return []
  return [`${shot.id}: ${names.join(', ')} came out differently the second time; a movement may use only its frame`]
}

/** The innermost names under which two values differ. A list counts as one value, unless its items have names. */
function differing(one: unknown, other: unknown, path: readonly string[]): string[] {
  if (JSON.stringify(one) === JSON.stringify(other)) return []
  const [names, others] = [namesIn(one), namesIn(other)]
  if (!(names && others)) return [path.slice(-2).join('.') || 'its timing']
  return Object.keys({ ...names, ...others }).flatMap((name) => differing(names[name], others[name], [...path, name]))
}

function namesIn(value: unknown): Readonly<Record<string, unknown>> | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  if (!Array.isArray(value)) return { ...value }
  const named = value.every((item) => typeof item === 'object' && item !== null && 'name' in item)
  return named ? Object.fromEntries(value.map((item) => [item.name, item])) : undefined
}

function inOrderOf(assumed: readonly Assumption[]): Assumption[] {
  return assumed.toSorted((one, other) => one.what.localeCompare(other.what))
}

function repeated(names: readonly string[]): Set<string> {
  return new Set(names.filter((name, index) => names.indexOf(name) !== index))
}
