import { describe, it, expect } from 'vitest'
import { createShownWorld, setTraffic, stepWorld, liveStats } from '../../src/sim/world'
import { gradeAll } from '../../src/sim/runner'
import type { LimiterState, Topology, World } from '../../src/sim/types'

/** shoppers + one bot → (rate limiter) → server */
function shop(o: { botRate: number; clients?: number; limit?: number; perClient?: number; cap?: number }): Topology {
  const first = o.limit == null ? 'srv' : 'rl'
  const nodes: Topology['nodes'] = [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: [first], perClient: o.perClient ?? 3, y: 130 },
    { id: 'bot', kind: 'bots', col: 0, label: 'Bot', to: [first], rate: o.botRate, clients: o.clients ?? 1, y: 300 },
    { id: 'srv', kind: 'server', col: 2, label: 'Servers', capacity: o.cap ?? 1000, color: '#3b82f6' },
  ]
  if (o.limit != null) nodes.push({ id: 'rl', kind: 'limiter', col: 1, label: 'Rate limiter', limit: o.limit, to: ['srv'] })
  return { colX: [90, 330, 600], nodes }
}
const run = (t: Topology, shoppers: number, secs = 8): World => {
  const w = createShownWorld(t, 1)
  setTraffic(w, shoppers)
  for (let i = 0; i < secs * 60; i++) stepWorld(w)
  return w
}

describe('bots and rate limiting', () => {
  it('on a full server, shoppers and bots lose about the same share of requests (nobody jumps the queue)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = createShownWorld(shop({ botRate: 1700, cap: 2000 }), seed)
      setTraffic(w, 1300) // 3,000 req/s into 2,000: about a third of everything is turned away (rates chosen not to march in step with the server)
      for (let i = 0; i < 2 * 60; i++) stepWorld(w)
      const s0 = { ...w.counters }, b0 = { ...w.botCounters }
      for (let i = 0; i < 10 * 60; i++) stepWorld(w)
      const shopperDrop = (w.counters.dropped - s0.dropped) / (w.counters.served - s0.served + w.counters.dropped - s0.dropped)
      const botDrop = (w.botCounters.dropped - b0.dropped) / (w.botCounters.served - b0.served + w.botCounters.dropped - b0.dropped)
      expect(shopperDrop).toBeGreaterThan(0.2)
      expect(Math.abs(shopperDrop - botDrop)).toBeLessThan(0.1)
    }
  })
  it('bots send their own requests, which never count as shoppers served or failed', () => {
    const w = run(shop({ botRate: 500 }), 0)
    expect(w.counters.served + w.counters.dropped).toBe(0)
    expect(w.botCounters.served).toBeGreaterThan(40)
  })
  it('a bot that overloads the server makes real shoppers fail', () => {
    expect(liveStats(run(shop({ botRate: 1500 }), 600)).dropPct).toBeGreaterThan(0.2)
  })
  it('a limiter blocks a bot above its per-client limit and lets ordinary shoppers through', () => {
    const w = run(shop({ botRate: 1500, limit: 10 }), 600)
    expect(w.botCounters.blocked / (w.botCounters.blocked + w.botCounters.served + w.botCounters.dropped)).toBeGreaterThan(0.95)
    expect(liveStats(w).dropPct).toBe(0)
    expect((w.nodes.rl as LimiterState).blocked).toBeGreaterThan(100)
  })
  it('a limiter that is too strict blocks real shoppers, and that counts as failure', () => {
    const w = run(shop({ botRate: 0, limit: 4, perClient: 6 }), 600)
    const p = w.counters.dropped / (w.counters.served + w.counters.dropped)
    expect(p).toBeGreaterThan(0.28)
    expect(p).toBeLessThan(0.38)
  })
  it('many bots each under the limit all get through', () => {
    const w = run(shop({ botRate: 2000, clients: 80, limit: 40, cap: 5000 }), 0)
    expect(w.botCounters.blocked).toBe(0)
  })
  it('a hidden case sets its own bots, and a case without bots has none', () => {
    const base = { mode: 'submit' as const, topology: shop({ botRate: 3000 }), seed: 1, maxFailPct: 0.02 }
    const quiet = gradeAll({ ...base, cases: [{ name: 'q', desc: '', need: 300, dur: 4, from: 1, at: () => 300 }] })
    expect(quiet.accepted).toBe(true)
    const attack = gradeAll({ ...base, cases: [{ name: 'a', desc: '', need: 300, dur: 4, from: 1, at: () => 300, bots: { rate: 3000, clients: 1 } }] })
    expect(attack.accepted).toBe(false)
  })
})
