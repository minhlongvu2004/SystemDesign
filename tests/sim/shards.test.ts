import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld, killNode } from '../../src/sim/world'
import type { Topology, World } from '../../src/sim/types'

/** shoppers → router (by key) → shards, each owning a fixed share of the data */
function shop(shares: number[]): Topology {
  const ids = shares.map((_, i) => `s${i}`)
  return {
    colX: [90, 330, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['router'] },
      { id: 'router', kind: 'balancer', col: 1, label: 'Router', rule: 'key', shares, to: ids },
      ...ids.map(id => ({ id, kind: 'database' as const, col: 2, label: id, capacity: 1000, color: '#8b5cf6' })),
    ],
  }
}
const arrivals = (w: World) => {
  const seen = new WeakSet<object>(), n: Record<string, number> = {}
  for (let i = 0; i < 360; i++) { stepWorld(w); for (const d of w.dots) if (d.source === 'router' && !seen.has(d)) { seen.add(d); n[d.target!] = (n[d.target!] ?? 0) + 1 } }
  return n
}

describe('routing by key', () => {
  it('sends each shard exactly its share', () => {
    const w = createWorld(shop([0.5, 0.3, 0.2]), 1)
    setTraffic(w, 1500)
    const n = arrivals(w), total = n.s0 + n.s1 + n.s2
    expect(Math.abs(n.s0 / total - 0.5)).toBeLessThan(0.02)
    expect(Math.abs(n.s1 / total - 0.3)).toBeLessThan(0.02)
    expect(Math.abs(n.s2 / total - 0.2)).toBeLessThan(0.02)
  })
  it('does not move a dead shard’s requests elsewhere: they fail', () => {
    const w = createWorld(shop([0.5, 0.5]), 1)
    setTraffic(w, 600)
    killNode(w, 's0')
    for (let i = 0; i < 240; i++) stepWorld(w)
    const before = w.counters.dropped
    const n = arrivals(w)
    expect(n.s0 ?? 0).toBe(0)
    expect(w.counters.dropped - before).toBeGreaterThan(20)
  })
})
