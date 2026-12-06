import { describe, it, expect } from 'vitest'
import { createWorld, stepWorld, setTraffic, killNode } from '../../src/sim/world'
import type { ServerState, World } from '../../src/sim/types'
import { direct, server } from './helpers'

/** Run at a fixed traffic and measure served/dropped dots between 2 s and 30 s (long enough to average out random bursts). */
function measure(traffic: number) {
  const w = createWorld(direct(server('a', 1000)), 1)
  setTraffic(w, traffic)
  let served = 0, dropped = 0
  while (w.now < 30) {
    const before = { ...w.counters }
    stepWorld(w)
    if (w.now >= 2) {
      served += w.counters.served - before.served
      dropped += w.counters.dropped - before.dropped
    }
  }
  // average wait from the last window of serve events
  const serves = w.events.filter(e => e.type === 'serve') as { wait: number }[]
  const wait = serves.reduce((a, e) => a + e.wait, 0) / Math.max(1, serves.length)
  return { dropPct: dropped / Math.max(1, served + dropped), ms: wait * 1000 + 40 }
}

describe('server block', () => {
  it('handles 800 req/s with almost no drops', () => {
    expect(measure(800).dropPct).toBeLessThan(0.01)
  })
  it('drops about a third at 1,500 req/s (capacity 1,000)', () => {
    const { dropPct } = measure(1500)
    expect(dropPct).toBeGreaterThan(0.28)
    expect(dropPct).toBeLessThan(0.38)
  })
  it('replies slowly when overloaded', () => {
    expect(measure(1500).ms).toBeGreaterThan(200)
  })
  it('drops everything and holds no queue after being killed', () => {
    const w: World = createWorld(direct(server('a', 1000)), 1)
    setTraffic(w, 1500)
    while (w.now < 3) stepWorld(w)
    killNode(w, 'a')
    const s = w.nodes.a as ServerState
    expect(s.queue.length).toBe(0)
    const served = w.counters.served
    while (w.now < 5) stepWorld(w)
    expect(w.counters.served).toBe(served)
    expect(w.counters.dropped).toBeGreaterThan(0)
    expect(s.queue.length).toBe(0)
  })
})
