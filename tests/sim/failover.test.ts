import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import type { CaseEvent, Topology, World } from '../../src/sim/types'

/** shoppers → load balancer (+ standby) → 3 servers → database (+ standby) */
function shop(o: { lb2?: boolean; db2?: boolean }): Topology {
  const servers = ['a', 'b', 'c']
  const dbs = o.db2 ? ['db', 'db2'] : ['db']
  return {
    colX: [70, 240, 440, 640],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: o.lb2 ? ['lb', 'lb2'] : ['lb'] },
      { id: 'lb', kind: 'balancer', col: 1, label: 'Load balancer', rule: 'rr', to: servers },
      ...(o.lb2 ? [{ id: 'lb2', kind: 'balancer' as const, col: 1, label: 'Standby balancer', rule: 'rr' as const, to: servers }] : []),
      ...servers.map(id => ({ id, kind: 'server' as const, col: 2, label: id, capacity: 1000, color: '#3b82f6', to: dbs })),
      ...dbs.map(id => ({ id, kind: 'database' as const, col: 3, label: id, capacity: 5000, color: '#8b5cf6' })),
    ],
  }
}
/** failed share of requests between `from` and `to` seconds */
function failShare(t: Topology, events: CaseEvent[], from: number, to: number): number {
  const w: World = createWorld(t, 1, events)
  setTraffic(w, 1200)
  let m = { served: 0, dropped: 0 }
  for (let i = 1; i <= to * 60; i++) {
    stepWorld(w)
    if (i === from * 60) m = { ...w.counters }
  }
  const s = w.counters.served - m.served, d = w.counters.dropped - m.dropped
  return d / Math.max(1, s + d)
}

describe('failover', () => {
  const lbDies: CaseEvent[] = [{ at: 1.5, kind: 'kill', node: 'lb' }]
  const dbDies: CaseEvent[] = [{ at: 1.5, kind: 'kill', node: 'db' }]
  it('a dead load balancer with no standby takes the whole shop down', () => expect(failShare(shop({}), lbDies, 4, 8)).toBeGreaterThan(0.9))
  it('a standby load balancer takes over once the health check notices', () => expect(failShare(shop({ lb2: true }), lbDies, 4, 8)).toBe(0))
  it('requests are lost in the moments before the switch', () => expect(failShare(shop({ lb2: true }), lbDies, 1.5, 3)).toBeGreaterThan(0.5))
  it('a dead database with no standby fails every request', () => expect(failShare(shop({}), dbDies, 4, 8)).toBeGreaterThan(0.9))
  it('servers switch to a standby database once the health check notices', () => expect(failShare(shop({ db2: true }), dbDies, 4, 8)).toBe(0))
})
