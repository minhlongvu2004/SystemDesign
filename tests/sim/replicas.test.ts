import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import { gradeAll } from '../../src/sim/runner'
import type { ServerState, Topology, World } from '../../src/sim/types'

/** shoppers → web → writes to the primary database, reads to replicas behind a balancer */
function shop(replicas: number, writeShare = 0.1): Topology {
  const ids = Array.from({ length: replicas }, (_, i) => `r${i}`)
  return {
    colX: [70, 230, 430, 640],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'], writeShare },
      { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 5000, color: '#3b82f6', to: replicas ? ['lb'] : ['db'], writeTo: 'db' },
      ...(replicas ? [{ id: 'lb', kind: 'balancer' as const, col: 2, label: 'Read balancer', rule: 'least' as const, to: ids }] : []),
      { id: 'db', kind: 'database', col: 3, label: 'Primary', capacity: 1000, color: '#8b5cf6' },
      ...ids.map(id => ({ id, kind: 'database' as const, col: 3, label: id, capacity: 800, color: '#a78bfa' })),
    ],
  }
}
const run = (t: Topology, traffic: number): World => {
  const w = createWorld(t, 1)
  setTraffic(w, traffic)
  for (let i = 0; i < 480; i++) stepWorld(w)
  return w
}
const util = (w: World, id: string) => (w.nodes[id] as ServerState).util

describe('reads and writes', () => {
  it('sends writes to the primary and reads to the replicas', () => {
    const w = run(shop(2), 1000)
    expect(util(w, 'db')).toBeGreaterThan(0.02)
    expect(util(w, 'db')).toBeLessThan(0.2) // ~100 writes/s of 1,000
    expect(util(w, 'r0') + util(w, 'r1')).toBeGreaterThan(4 * util(w, 'db')) // ~900 reads/s vs ~100 writes/s
  })
  it('with no replicas everything lands on the primary', () => expect(util(run(shop(0), 700), 'db')).toBeGreaterThan(0.55))
  it('marks exactly the write share of requests as writes', () => {
    const w = createWorld(shop(2, 0.25), 1)
    let writes = 0, total = 0
    setTraffic(w, 1000)
    const seen = new WeakSet<object>()
    for (let i = 0; i < 300; i++) { stepWorld(w); for (const d of w.dots) if (d.source === 'shop' && !seen.has(d)) { seen.add(d); total++; if (d.write) writes++ } }
    expect(total).toBeGreaterThan(40)
    expect(Math.abs(writes / total - 0.25)).toBeLessThan(0.05)
  })
  it('a case can set its own write share', () => {
    const base = { mode: 'submit' as const, topology: shop(3, 0.1), seed: 1, maxFailPct: 0.02 }
    const c = { name: 'c', desc: '', need: 1500, dur: 6, from: 1.5, at: () => 1500 }
    expect(gradeAll({ ...base, cases: [c] }).accepted).toBe(true)
    expect(gradeAll({ ...base, cases: [{ ...c, writeShare: 0.9 }] }).accepted).toBe(false)
  })
})
