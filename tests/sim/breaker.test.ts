import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import type { NodeSpec, ServerState, Topology, World } from '../../src/sim/types'

type Web = Pick<NodeSpec, 'pool' | 'callTimeoutS' | 'breaker'>
/** shoppers (half of them pay) → web server → payments */
function shop(web: Web = {}, timeoutS = 2.5): Topology {
  return {
    colX: [100, 330, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'], writeShare: 0.5, timeoutS },
      { id: 'web', kind: 'server', col: 1, label: 'Web server', capacity: 3000, color: '#3b82f6', writeTo: 'pay', ...web },
      { id: 'pay', kind: 'server', col: 2, label: 'Payments', capacity: 800, color: '#10b981' },
    ],
  }
}
const run = (w: World, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) stepWorld(w) }
const lag = (w: World, s: number) => { (w.nodes.pay as ServerState).lag = s }
const failPct = (w: World, from: { served: number; dropped: number }) => {
  const sv = w.counters.served - from.served, dr = w.counters.dropped - from.dropped
  return dr / Math.max(1, sv + dr)
}
const mark = (w: World) => ({ served: w.counters.served, dropped: w.counters.dropped })

describe('a healthy dependency', () => {
  it('serves everything, with or without a pool, call timeout and breaker', () => {
    for (const web of [{}, { pool: 1000, callTimeoutS: 1.5, breaker: { slowS: 1, failures: 12, windowS: 5, cooldownS: 4 } }]) {
      const w = createWorld(shop(web), 1)
      setTraffic(w, 1200); run(w, 2)
      const m = mark(w); run(w, 6)
      expect(failPct(w, m)).toBeLessThan(0.01)
    }
  })
  it('a call takes under a second, so a 1.5 s timeout never fires', () => {
    const w = createWorld(shop({ pool: 1000, callTimeoutS: 1.5, breaker: { slowS: 1, failures: 12, windowS: 5, cooldownS: 4 } }), 1)
    setTraffic(w, 1200); run(w, 8)
    expect((w.nodes.web as ServerState).guard.state).toBe('closed')
    expect(w.counters.dropped).toBe(0)
  })
})

describe('a hanging dependency', () => {
  it('without a pool, the web server never runs out; payments only count as failed once their late answers come back', () => {
    const w = createWorld(shop(), 1)
    setTraffic(w, 1200); run(w, 2); lag(w, 8); run(w, 6)
    expect(w.counters.dropped).toBe(0) // browsing is fine, and the hung payments haven't answered yet
    run(w, 8)
    expect(w.counters.dropped).toBeGreaterThan(20) // the shoppers gave up long ago; now the wasted answers are counted
  })
  it('with a pool and no breaker, the pool fills with waiting payments and takes browsing down too', () => {
    const w = createWorld(shop({ pool: 1000 }), 1)
    setTraffic(w, 1200); run(w, 2); lag(w, 8); run(w, 5)
    const m = mark(w); run(w, 4)
    expect(failPct(w, m)).toBeGreaterThan(0.9)
  })
  it('a call timeout alone frees slots, so a small pool still holds up', () => {
    const w = createWorld(shop({ pool: 1000, callTimeoutS: 0.7 }), 1)
    setTraffic(w, 1200); run(w, 2); lag(w, 8); run(w, 5)
    const m = mark(w); run(w, 4)
    expect(failPct(w, m)).toBeLessThan(0.6) // only the payments fail
  })
  it('a breaker opens, fails payments fast, and lets browsing through', () => {
    const w = createWorld(shop({ pool: 1000, callTimeoutS: 1, breaker: { slowS: 0.8, failures: 8, windowS: 5, cooldownS: 3 } }), 1)
    setTraffic(w, 1200); run(w, 2); lag(w, 8); run(w, 4)
    expect((w.nodes.web as ServerState).guard.state).not.toBe('closed')
    const m = mark(w); run(w, 3)
    expect(failPct(w, m)).toBeLessThan(0.55)
    expect(failPct(w, m)).toBeGreaterThan(0.4)
  })
  it('with a long call timeout, only a breaker that notices slow calls early keeps the pool from filling', () => {
    const outage = (web: Web) => {
      const w = createWorld(shop(web), 1)
      setTraffic(w, 1200); run(w, 2); lag(w, 12); run(w, 4)
      const m = mark(w); run(w, 4)
      return failPct(w, m)
    }
    expect(outage({ pool: 1500, callTimeoutS: 6 })).toBeGreaterThan(0.7)
    expect(outage({ pool: 1500, callTimeoutS: 6, breaker: { slowS: 0.8, failures: 8, windowS: 5, cooldownS: 3 } })).toBeLessThan(0.6)
  })
  it('closes again after the dependency recovers', () => {
    const w = createWorld(shop({ pool: 1000, callTimeoutS: 1, breaker: { slowS: 0.8, failures: 8, windowS: 5, cooldownS: 3 } }), 1)
    setTraffic(w, 1200); run(w, 2); lag(w, 8); run(w, 4); lag(w, 0); run(w, 12)
    const g = (w.nodes.web as ServerState).guard
    expect(g.state).toBe('closed')
    const m = mark(w); run(w, 4)
    expect(failPct(w, m)).toBeLessThan(0.01)
  })
  it('a breaker that trips on a short blip fails payments for the whole cooldown', () => {
    const w = createWorld(shop({ pool: 1000, callTimeoutS: 1, breaker: { slowS: 0.8, failures: 2, windowS: 5, cooldownS: 4 } }), 1)
    setTraffic(w, 1200); run(w, 2); lag(w, 8); run(w, 0.4); lag(w, 0)
    const m = mark(w); run(w, 3.5)
    expect(failPct(w, m)).toBeGreaterThan(0.15)
  })
})

describe('the lag event', () => {
  it('holds answers back for the lag and shows it in the reply time', () => {
    const w = createWorld(shop({}, 99), 1)
    setTraffic(w, 400); lag(w, 1); run(w, 6)
    const ms = (w.counters.waitSum / Math.max(1, w.counters.served)) * 1000
    expect(ms).toBeGreaterThan(400) // half the requests wait a second
  })
})
