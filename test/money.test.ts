/** M0 criterion 10: lease and cap arithmetic, with every rounding against us. */
import {
  exposureCents,
  leaseMinutes,
  maxLeaseMinutes,
  podSpendCents,
  priceCents,
  projectionCents,
  typedCents,
  withinCap,
  withinLease,
} from '@wf/core'
import { describe, expect, it } from 'vitest'

describe('lease and money', () => {
  it('accepts a lease equal to the maximum and refuses one minute more', () => {
    expect(withinLease(60, 60)).toBe(true)
    expect(withinLease(61, 60)).toBe(false)
  })

  it('rounds a lease up to whole minutes', () => {
    // 600 s spare + 1.5 × 2284 s = 4026 s = 67.1 min.
    const parts = { coldStartSeconds: 0, uploadSeconds: 0, holdSeconds: 0, jobSeconds: 2284 }
    expect(leaseMinutes(parts)).toBe(68)
    expect(leaseMinutes({ ...parts, jobSeconds: 2280 })).toBe(67)
    expect(maxLeaseMinutes(68)).toBe(70)
    expect(maxLeaseMinutes(70)).toBe(70)
  })

  it('counts every part of a lease, and all ten spare minutes', () => {
    // Each of these is one second past a whole minute with all 600 spare seconds counted.
    for (const part of ['coldStartSeconds', 'uploadSeconds', 'holdSeconds'] as const) {
      const none = { coldStartSeconds: 0, uploadSeconds: 0, holdSeconds: 0, jobSeconds: 400 }
      expect(leaseMinutes(none), 'without').toBe(20)
      expect(leaseMinutes({ ...none, [part]: 1 }), part).toBe(21)
    }
  })

  it('never rounds a price, a projection or an exposure down', () => {
    expect(priceCents(1.39)).toBe(139)
    expect(priceCents(1.390001)).toBe(140)
    expect(priceCents(0.1 + 0.2)).toBe(30)
    expect(priceCents(1.3900004)).toBe(140)
    expect(projectionCents(139, 60)).toBe(139)
    expect(projectionCents(139, 61)).toBe(142)
    // 139 × (60 × 60 + 450) / 3600 = 156.375 cents.
    expect(exposureCents(139, 60)).toBe(157)
    expect(podSpendCents(0, 139, 3600)).toBe(151)
    expect(podSpendCents(200, 139, 3600)).toBe(200)
  })

  it('holds the cap to the cent', () => {
    expect(withinCap(500, 300, 200, 1000)).toBe(true)
    expect(withinCap(500, 300, 201, 1000)).toBe(false)
  })

  it('takes a typed amount exactly or not at all', () => {
    expect(typedCents('20')).toBe(2000)
    expect(typedCents('0.1')).toBe(10)
    for (const bad of ['1.005', '-1', '1e3', '$5', '']) expect(() => typedCents(bad), bad).toThrow('WF-E-VALUE')
  })

  it('refuses what is not a whole amount', () => {
    expect(() => projectionCents(1.5, 1)).toThrow('WF-E-VALUE')
    expect(() => exposureCents(139, 0.5)).toThrow('WF-E-VALUE')
    expect(() => podSpendCents(0.5, 139, 1)).toThrow('WF-E-VALUE')
    expect(() => priceCents(Number.NaN)).toThrow('WF-E-VALUE')
  })
})
