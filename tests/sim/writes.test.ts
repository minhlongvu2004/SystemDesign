import { describe, it, expect } from 'vitest'
import { gradeAll } from '../../src/sim/runner'
import type { Topology } from '../../src/sim/types'

const topo: Topology = {
  colX: [70, 400],
  nodes: [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'S', to: ['srv'], writeShare: 0.25 },
    { id: 'srv', kind: 'server', col: 1, label: 'S', capacity: 1000 },
  ],
}
const run = (traffic: number, maxWriteFailPct?: number) => gradeAll({
  mode: 'submit', topology: topo, seed: 1, maxFailPct: 1, maxWriteFailPct,
  cases: [{ name: 'c', desc: '', need: traffic, at: () => traffic, dur: 8, from: 2 }],
})

describe('failed writes, counted on their own', () => {
  it('is only reported when graded', () => expect(run(500).results[0].writeFailPct).toBeUndefined())
  it('tracks the share of failed writes', () => {
    expect(run(500, 0.02).results[0].writeFailPct).toBe(0)
    expect(run(2000, 0.02).results[0].writeFailPct!).toBeGreaterThan(0.3)
    expect(run(2000, 0.02).accepted).toBe(false)
  })
})
