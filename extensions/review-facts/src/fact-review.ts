import type { Catalogue, Cut, CutShot } from '@wonderframe/core'
import type { FactSheet } from './fact-sheet'

/** Every shot rests on a sourced fact, and everything the picture bends is admitted. */
export class FactReview {
  constructor(
    private readonly catalogue: Catalogue,
    private readonly sheet: FactSheet,
  ) {}

  examine({ shots }: Cut): string[] {
    const shown = new Set(shots.map(({ scene }) => scene.id))
    const supported = new Set(this.sheet.facts.flatMap(({ scenes }) => scenes))
    return [
      ...[...shown.difference(supported)].map((id) => `${id}: no sourced fact supports this shot`),
      ...[...supported.difference(shown)].map((id) => `facts.json mentions a shot called "${id}", which is not there`),
      ...shots.flatMap((shot) => this.undeclared(shot)),
    ]
  }

  /** Controls that bend the facts when they move, and really do move, and that the fact sheet does not own up to. */
  private undeclared({ scene }: CutShot): string[] {
    const { simplifications } = this.sheet
    return Object.entries(scene.controls).flatMap(([alias, tracks]) => {
      const drivers = this.catalogue.find(scene.cast[alias]?.id ?? '')?.drivers ?? {}
      return Object.entries(tracks)
        .filter(([, values]) => values.some((value) => value !== values[0]))
        .map(([name]) => ({ name, declare: drivers[name]?.declare ?? '' }))
        .filter(({ declare }) => declare !== '' && !simplifications.includes(declare))
        .map(({ name, declare }) => `${scene.id}: "${alias}.${name}" bends the facts; declare "${declare}"`)
    })
  }
}
