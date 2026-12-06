import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import type { QueueState, Topology, World } from '../../src/sim/types'

/** shoppers → web → order queue → workers */
function shop(o: { capacity: number; maxWait: number; workers: number }): Topology {
  const ids = Array.from({ length: o.workers }, (_, i) => `w${i}`)
  return {
    colX: [70, 220, 420, 630],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
      { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 5000, color: '#3b82f6', to: ['q'] },
      { id: 'q', kind: 'queue', col: 2, label: 'Order queue', capacity: o.capacity, maxWait: o.maxWait, to: ids },
      ...ids.map(id => ({ id, kind: 'server' as const, col: 3, label: id, capacity: 600, color: '#10b981' })),
    ],
  }
}
function run(t: Topology, traffic: (s: number) => number, secs: number): World {
  const w = createWorld(t, 1)
  for (let i = 0; i < secs * 60; i++) { setTraffic(w, traffic(i / 60)); stepWorld(w) }
  return w
}
const failPct = (w: World) => w.counters.dropped / Math.max(1, w.counters.served + w.counters.dropped)

describe('message queue', () => {
  it('answers shoppers straight away and lets workers finish the jobs later', () => {
    const w = run(shop({ capacity: 200, maxWait: 4, workers: 2 }), () => 600, 6)
    expect(failPct(w)).toBe(0)
    expect(w.jobCounters.done).toBeGreaterThan(40)
    expect(w.events.filter(e => e.type === 'serve').every(e => e.type === 'serve' && e.wait < 0.05)).toBe(true)
  })
  it('soaks up a short spike bigger than the workers can handle', () => {
    const spike = (s: number) => (s > 1 && s < 4 ? 2500 : 300)
    expect(failPct(run(shop({ capacity: 200, maxWait: 4, workers: 2 }), spike, 12))).toBe(0)
  })
  it('overflows when the spike is bigger than the queue', () => {
    const spike = (s: number) => (s > 1 && s < 4 ? 2500 : 300)
    expect(failPct(run(shop({ capacity: 40, maxWait: 4, workers: 2 }), spike, 12))).toBeGreaterThan(0.05)
  })
  it('throws away jobs that wait too long when workers fall behind for good', () => {
    const w = run(shop({ capacity: 1000, maxWait: 4, workers: 1 }), () => 1000, 14)
    expect(w.jobCounters.expired).toBeGreaterThan(0)
    expect(failPct(w)).toBeGreaterThan(0.05)
    expect((w.nodes.q as QueueState).jobs.length).toBeLessThan(1000)
  })
})
