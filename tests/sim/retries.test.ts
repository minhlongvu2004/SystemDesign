import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld, killNode } from '../../src/sim/world'
import type { NodeSpec, ServerState, Topology, World } from '../../src/sim/types'

type Retry = NonNullable<NodeSpec['retry']>
function shop(retry?: Retry): Topology {
  return {
    colX: [100, 420],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['s'], retry, timeoutS: 0.45 },
      { id: 's', kind: 'server', col: 1, label: 'Server', capacity: 2000, color: '#3b82f6' },
    ],
  }
}
const INSTANT: Retry = { max: 3, delayS: 0.05, backoff: false, jitter: false }
const BACKOFF: Retry = { max: 3, delayS: 0.5, backoff: true, jitter: true }
const BUDGET: Retry = { ...BACKOFF, budget: 0.5 }
const run = (w: World, s: number) => { for (let i = 0; i < Math.round(s * 60); i++) stepWorld(w) }
/** 1,000 req/s, a 2-second spike to 3,000, then back to 1,000 for 6 s */
function spike(retry?: Retry): World {
  const w = createWorld(shop(retry), 1)
  setTraffic(w, 1000); run(w, 3)
  setTraffic(w, 3000); run(w, 2)
  setTraffic(w, 1000); run(w, 6)
  return w
}
/** 1,000 req/s with the server down for 0.4 s; failures counted from 1.5 s on */
function hiccup(retry?: Retry): number {
  const w = createWorld(shop(retry), 1)
  setTraffic(w, 1000); run(w, 1.5)
  const d0 = w.counters.dropped, s0 = w.counters.served
  run(w, 1.5); killNode(w, 's'); run(w, 0.4)
  w.scheduled.push({ at: w.now, kind: 'revive', node: 's' }); run(w, 5)
  const d = w.counters.dropped - d0
  return d / (d + w.counters.served - s0)
}
const stillDropping = (w: World) => w.now - (w.nodes.s as ServerState).lastDrop < 0.5

describe('retries and timeouts', () => {
  it('without retries the server recovers once the spike ends', () => expect(stillDropping(spike())).toBe(false))
  it('instant retries keep it overloaded long after the spike: a retry storm', () => expect(stillDropping(spike(INSTANT))).toBe(true))
  it('backoff alone still storms: timed-out work keeps coming back', () => expect(stillDropping(spike(BACKOFF))).toBe(true))
  it('backoff with a retry budget recovers', () => expect(stillDropping(spike(BUDGET))).toBe(false))
  it('a revive event brings a dead server back', () => {
    const w = createWorld(shop(), 1)
    killNode(w, 's')
    w.scheduled.push({ at: 0.5, kind: 'revive', node: 's' })
    run(w, 1)
    expect((w.nodes.s as ServerState).alive).toBe(true)
  })
  it('retries rescue requests lost in a short hiccup', () => {
    expect(hiccup()).toBeGreaterThan(0.04)
    expect(hiccup(BUDGET)).toBeLessThan(0.01)
  })
  it('a request that runs out of tries counts as one failure', () => {
    const w = createWorld(shop(INSTANT), 1)
    killNode(w, 's')
    const seen = new WeakSet<object>()
    let fresh = 0, retried = 0
    const watch = (s: number) => { for (let i = 0; i < s * 60; i++) { stepWorld(w); for (const d of w.dots) if (d.source === 'shop' && !seen.has(d)) { seen.add(d); if (d.tries) retried++; else fresh++ } } }
    setTraffic(w, 500); watch(1)
    setTraffic(w, 0); watch(2)
    expect(retried).toBeGreaterThan(fresh) // each was tried again…
    expect(w.counters.dropped).toBe(fresh) // …but counts as one failure
  })
})
