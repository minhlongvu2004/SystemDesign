import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld, liveStats } from '../../src/sim/world'
import { gradeAll } from '../../src/sim/runner'
import type { Topology } from '../../src/sim/types'

/** shoppers → (edge cache) → a far-away origin server */
function shop(hitRate: number | null): Topology {
  const origin = { id: 'origin', kind: 'server' as const, col: 2, label: 'Origin', capacity: 4000, color: '#3b82f6', netMs: 250 }
  if (hitRate == null) return { colX: [90, 330, 600], nodes: [{ id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['origin'] }, origin] }
  return {
    colX: [90, 330, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['cdn'] },
      { id: 'cdn', kind: 'cache', col: 1, label: 'CDN edge', hitRate, to: ['origin'], netMs: 10 },
      origin,
    ],
  }
}
const ms = (t: Topology) => {
  const w = createWorld(t, 1)
  setTraffic(w, 300)
  for (let i = 0; i < 600; i++) stepWorld(w)
  return liveStats(w).ms!
}

describe('network distance', () => {
  it('a far-away part adds its distance to the reply time', () => {
    const far = ms(shop(null))
    expect(far).toBeGreaterThan(290) // 40 + 250 + ~12 work
    expect(far).toBeLessThan(330)
  })
  it('a nearby edge cache with many hits brings the average down', () => expect(ms(shop(0.9))).toBeLessThan(100))
  it('grading can require an average reply time', () => {
    const base = { mode: 'submit' as const, seed: 1, maxFailPct: 0.02, maxMs: 150, cases: [{ name: 'c', desc: '', need: 300, dur: 5, from: 1, at: () => 300 }] }
    const slow = gradeAll({ ...base, topology: shop(null) })
    expect(slow.accepted).toBe(false)
    expect(slow.results[0].ms).toBeGreaterThan(150)
    expect(gradeAll({ ...base, topology: shop(0.9) }).accepted).toBe(true)
  })
})
