import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import { serverOn } from '../../src/sim/ops'
import type { Topology, World } from '../../src/sim/types'

/** shoppers → an autoscaling balancer → up to 6 servers, 2 always on */
function shop(target: number): Topology {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  return {
    colX: [90, 330, 600],
    nodes: [
      { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['lb'] },
      { id: 'lb', kind: 'balancer', col: 1, label: 'LB', rule: 'least', to: ids, autoscale: { min: 2, target, bootS: 3 } },
      ...ids.map(id => ({ id, kind: 'server' as const, col: 2, label: id, capacity: 1000, color: '#3b82f6' })),
    ],
  }
}
const run = (w: World, s: number) => { for (let i = 0; i < s * 60; i++) stepWorld(w) }
const onCount = (w: World) => ['a', 'b', 'c', 'd', 'e', 'f'].filter(id => serverOn(w, id)).length

describe('autoscaling', () => {
  it('starts with only the always-on servers', () => {
    const w = createWorld(shop(0.6), 1)
    expect(onCount(w)).toBe(2)
  })
  it('keeps the minimum when traffic is low', () => {
    const w = createWorld(shop(0.6), 1)
    setTraffic(w, 400)
    run(w, 6)
    expect(onCount(w)).toBe(2)
  })
  it('adds servers to bring busyness near the target', () => {
    const w = createWorld(shop(0.6), 1)
    setTraffic(w, 1500)
    run(w, 8)
    expect(onCount(w)).toBe(3) // 1,500 / (0.6 × 1,000) → 3
  })
  it('a higher target runs hotter with fewer servers', () => {
    const w = createWorld(shop(0.9), 1)
    setTraffic(w, 1500)
    run(w, 8)
    expect(onCount(w)).toBe(2)
  })
  it('a new server takes its boot time before it gets requests', () => {
    const w = createWorld(shop(0.6), 1)
    setTraffic(w, 1500)
    run(w, 1.5)
    const got = () => w.dots.filter(d => d.target === 'c').length
    expect(serverOn(w, 'c')).toBe(false)
    expect(got()).toBe(0)
    let decided = -1
    for (let i = 0; i < 600 && decided < 0; i++) { stepWorld(w); if ((w.nodes.c as { bootAt: number | null }).bootAt != null) decided = w.now }
    expect(decided).toBeGreaterThan(0)
    run(w, 2.9)
    expect(serverOn(w, 'c')).toBe(false) // still starting
    expect(got()).toBe(0)
    run(w, 0.2)
    expect(serverOn(w, 'c')).toBe(true)
  })
})
