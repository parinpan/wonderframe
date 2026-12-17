import { Catalogue, type Cut, type Resource } from '@wonderframe/core'
import { describe, expect, test } from 'vitest'
import { FactReview, type FactSheet } from '../src'

const slide = { summary: 'Slides', positions: { shut: 0, open: 1 }, mix: 'exclusive' } as const
const gateThat = (more: object): Resource => ({
  id: 'library/gate',
  folder: '/library/resources/gate',
  definition: {
    summary: 'A gate',
    licence: 'invented',
    parts: {},
    controls: { slide: { ...slide, ...more } },
    surfaces: {},
    forms: { any: './gate.any' },
  },
})
const gate = gateThat({})
const plan = {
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
    const bent = gateThat({ declare: 'It slides too fast.' })
    const sheet = { facts: [fact], simplifications: [] }
    expect(new FactReview(new Catalogue([bent]), sheet).examine(cutWith(still))).toEqual([])
  })

  test('a control that bends the facts must be declared', () => {
    const declare = 'The gate slides faster than a real one.'
    const bent = gateThat({ declare })
    expect(examine({}, bent)).toEqual([expect.stringContaining(declare)])
    expect(examine({ simplifications: [declare] }, bent)).toEqual([])
  })
})
