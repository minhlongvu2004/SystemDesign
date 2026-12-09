import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import { hitRateNow } from '../../src/sim/blocks/cache'
import type { CaseEvent, Topology } from '../../src/sim/types'

const topo = (o: { coalesce?: boolean; replica?: boolean } = {}): Topology => ({
  colX: [70, 300, 600],
  nodes: [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'S', to: ['cache'] },
    { id: 'cache', kind: 'cache', col: 1, label: 'C', hitRate: 0.8, to: ['db'], ...o },
    { id: 'db', kind: 'database', col: 2, label: 'D', capacity: 100000 },
  ],
})
const flush = (crash: boolean): CaseEvent => ({ at: 1, kind: 'flush', node: 'cache', share: 0.8, holdS: 1, refillS: 2, dup: 0.5, crash })
const at = (t: Topology, e: CaseEvent, s: number) => {
  const w = createWorld(t, 1, [e])
  setTraffic(w, 1000)
  while (w.now < s) stepWorld(w)
  return hitRateNow(w, 'cache')
}

describe('cache flush event', () => {
  it('loses the hits, holds, then refills evenly', () => {
    expect(at(topo(), flush(false), 0.5)).toBeCloseTo(0.8)
    expect(at(topo(), flush(false), 1.5)).toBeCloseTo(0, 1)
    expect(at(topo(), flush(false), 3)).toBeCloseTo(0.4, 1)
    expect(at(topo(), flush(false), 4.5)).toBeCloseTo(0.8)
  })
  it('lets coalescing keep the repeated misses as hits', () => expect(at(topo({ coalesce: true }), flush(false), 1.5)).toBeCloseTo(0.4, 1))
  it('lets a replica ignore a crash, but not an expiry', () => {
    expect(at(topo({ replica: true }), flush(true), 1.5)).toBeCloseTo(0.8)
    expect(at(topo({ replica: true }), flush(false), 1.5)).toBeCloseTo(0, 1)
  })
})
