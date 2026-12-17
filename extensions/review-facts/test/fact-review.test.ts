import { Catalogue, type Cut, type Resource } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { FactReview, type FactSheet } from '../src'

const slide: Resource['drivers'][string] = {
  summary: 'Slides',
  positions: { shut: 0, open: 1 },
  start: 'shut',
  seconds: 1,
  ease: 'settle',
  mix: 'exclusive',
  declare: '',
}
const gate: Resource = {
  id: 'instrument.gate',
  kind: 'instrument',
  mood: '',
  version: '1.0.0',
  status: 'provisional',
  summary: 'A gate',
  tags: [],
  module: 'gate',
  anchors: {},
  drivers: { slide },
  options: {},
  reveals: {},
  slots: {},
  data: [],
  sources: [],
}
const plan = {
  set: { id: 'set.room' },
  cast: { gate: { id: gate.id } },
  controls: { gate: { slide: [0, 0.5, 1] } },
}
const cutWith = (stage: object) =>
  ({ shots: [{ id: 'one', layers: [{ kind: 'stage', content: { plan: stage } }] }] }) as unknown as Cut

const source = { title: 'A book', url: 'https://example.org', accessed: '2026-12-17' }
const fact = { id: 'gates', claim: 'Gates slide.', scenes: ['one'], sources: [source] }
const examine = (sheet: Partial<FactSheet> = {}, resource = gate) =>
  new FactReview(new Catalogue([resource]), { facts: [fact], simplifications: [], ...sheet }).examine(cutWith(plan))

describe('facts', () => {
  test('a supported shot passes', () => expect(examine()).toEqual([]))

  test('a shot without a fact, and a fact without a shot, are both named', () => {
    expect(examine({ facts: [{ ...fact, scenes: ['two'] }] })).toEqual([
      expect.stringContaining('one: no sourced fact'),
      expect.stringContaining('"two"'),
    ])
  })

  test('a control that stays still bends nothing', () => {
    const still = { ...plan, controls: { gate: { slide: [1, 1, 1] } } }
    const bent = { ...gate, drivers: { slide: { ...slide, declare: 'It slides too fast.' } } }
    const sheet = { facts: [fact], simplifications: [] }
    expect(new FactReview(new Catalogue([bent]), sheet).examine(cutWith(still))).toEqual([])
  })

  test('a control that bends the facts must be declared', () => {
    const declare = 'The gate slides faster than a real one.'
    const bent = { ...gate, drivers: { slide: { ...slide, declare } } }
    expect(examine({}, bent)).toEqual([expect.stringContaining(declare)])
    expect(examine({ simplifications: [declare] }, bent)).toEqual([])
  })
})
