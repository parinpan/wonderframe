import type { Catalogue } from './catalogue'
import type { SceneSpeechData } from './narration-track'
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

/** Turns "what happens" into a cut: every shot resolved, timed and placed in the film. */
export class ProductionCompiler {
  constructor(
    private readonly catalogue: Catalogue,
    private readonly style: Style,
  ) {}

  compile(given: Production, givenWords: Words, speech: Readonly<Record<string, SceneSpeechData>>): Cut {
    const production = ProductionSchema.parse(given)
    const words = WordsSchema.parse(givenWords)
    const problems: string[] = []
    const report = (problem: string) => problems.push(problem)

    for (const id of repeated(production.shots.map((shot) => shot.id))) report(`two shots are called "${id}"`)

    const shots: CutShot[] = []
    let durationInFrames = 0
    for (const shot of production.shots) {
      const spoken = shot.say === undefined ? null : (speech[shot.say] ?? null)
      if (shot.say !== undefined && !(words[shot.say] && spoken)) {
        report(`${shot.id}: no words or timing for "${shot.say}"`)
        continue
      }
      const context = { catalogue: this.catalogue, style: this.style, words, report }
      const compiled = new ShotCompiler(shot, spoken, context).compile(durationInFrames)
      shots.push(compiled)
      durationInFrames += compiled.scene.durationInFrames
    }

    const { fps } = this.style.format
    const seconds = durationInFrames / fps
    const limit = production.maximumSeconds ?? this.style.pacing.maximumSeconds
    if (seconds > limit) report(`runs ${seconds.toFixed(1)} s; the limit is ${limit} s`)
    if (problems.length > 0) throw new ProductionProblems(problems)
    return { id: production.id, fps, durationInFrames, shots }
  }
}

function repeated(names: readonly string[]): Set<string> {
  return new Set(names.filter((name, index) => names.indexOf(name) !== index))
}
