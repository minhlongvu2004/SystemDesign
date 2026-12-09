import { describe, it, expect } from 'vitest'
import { gradeAll } from '../../src/sim/runner'
import type { Topology } from '../../src/sim/types'

const topo = (dedupe: boolean, writeShare: number): Topology => ({
  colX: [70, 400],
  nodes: [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'S', to: ['pay'], retry: { max: 1, delayS: 0.2, backoff: false, jitter: false }, timeoutS: 1, writeShare },
    { id: 'pay', kind: 'server', col: 1, label: 'P', capacity: 3000, dedupe },
  ],
})
const run = (dedupe: boolean, writeShare = 1) => gradeAll({
  mode: 'submit', topology: topo(dedupe, writeShare), seed: 1, maxFailPct: 1, maxDup: 0,
  cases: [{ name: 'c', desc: '', need: 1000, at: () => 1000, dur: 10, from: 1, events: [{ at: 2, kind: 'lag', node: 'pay', s: 3 }, { at: 3, kind: 'lag', node: 'pay', s: 0 }] }],
}).results[0]

describe('writes done twice', () => {
  it('counts a retried write whose first try went through', () => expect(run(false).dup).toBeGreaterThan(600))
  it('answers repeats from saved results with dedupe', () => expect(run(true).dup).toBe(0))
  it('never counts reads', () => expect(run(false, 0).dup).toBe(0))
})
