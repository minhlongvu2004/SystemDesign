import { describe, it, expect } from 'vitest'
import { createWorld, stepWorld, setTraffic, killNode } from '../../src/sim/world'
import { pickTarget } from '../../src/sim/blocks/balancer'
import type { ServerState, World } from '../../src/sim/types'
import { balanced, server } from './helpers'

/** Fraction of dots dropped between t0 and t1 (traffic already set). */
function dropBetween(w: World, t0: number, t1: number): { dropped: number; pct: number } {
  while (w.now < t0) stepWorld(w)
  const c0 = { ...w.counters }
  while (w.now < t1) stepWorld(w)
  const s = w.counters.served - c0.served, d = w.counters.dropped - c0.dropped
  return { dropped: d, pct: d / Math.max(1, s + d) }
}

describe('balancer block', () => {
  it('round robin takes strict turns', () => {
    const w = createWorld(balanced('rr', server('a', 1000), server('b', 1000), server('c', 1000)), 1)
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 }
    for (let i = 0; i < 300; i++) counts[pickTarget(w, 'lb')!]++
    expect(counts).toEqual({ a: 100, b: 100, c: 100 })
  })

  it('least busy uses a big + small pair fully at 3,000 req/s', () => {
    const w = createWorld(balanced('least', server('big', 3000), server('small', 1000)), 1)
    setTraffic(w, 3000)
    expect(dropBetween(w, 2, 12).pct).toBeLessThan(0.02)
  })

  it('round robin overloads the small server of a big + small pair', () => {
    const w = createWorld(balanced('rr', server('big', 3000), server('small', 1000)), 1)
    setTraffic(w, 3000)
    expect(dropBetween(w, 2, 12).pct).toBeGreaterThan(0.1)
  })

  it('loses a few requests until the health check notices a crash, then none', () => {
    const w = createWorld(balanced('rr', server('a', 1000), server('b', 1000), server('c', 1000)), 1, [{ at: 2, kind: 'kill', node: 'c' }])
    setTraffic(w, 1500)
    expect(dropBetween(w, 0.5, 1.95).dropped).toBe(0)
    expect(dropBetween(w, 2, 3.6).dropped).toBeGreaterThan(0)
    while (w.now < 3.7) stepWorld(w)
    expect((w.nodes.c as ServerState).detected).toBe(true)
    expect(dropBetween(w, 4.5, 8).dropped).toBe(0)
  })

  it('drops everything, without throwing, when no server is left', () => {
    const w = createWorld(balanced('rr', server('a', 1000)), 1)
    setTraffic(w, 500)
    while (w.now < 1) stepWorld(w)
    killNode(w, 'a')
    const served = w.counters.served
    expect(() => { while (w.now < 5) stepWorld(w) }).not.toThrow()
    expect(w.counters.served).toBe(served)
    expect(pickTarget(w, 'lb')).toBeNull()
  })
})
