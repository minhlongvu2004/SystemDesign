import { describe, it, expect } from 'vitest'
import { gradeAll } from '../../src/sim/runner'
import type { Topology } from '../../src/sim/types'

const topo = (lagS: number): Topology => ({
  colX: [70, 300, 600],
  nodes: [
    { id: 'shop', kind: 'shoppers', col: 0, label: 'S', to: ['db', 'copy'] },
    { id: 'db', kind: 'database', col: 1, label: 'D', capacity: 5000, copies: ['copy'] },
    { id: 'copy', kind: 'database', col: 2, label: 'C', capacity: 5000, lagS },
  ],
})
const run = (lagS: number, maxLost?: number) => gradeAll({
  mode: 'submit', topology: topo(lagS), seed: 1, maxFailPct: 1, maxLost,
  cases: [{ name: 'c', desc: '', need: 1000, at: () => 1000, dur: 6, from: 4, events: [{ at: 3, kind: 'kill', node: 'db' }] }],
})

describe('lost writes when a database with copies dies', () => {
  it('loses about lag × traffic with an async copy', () => {
    const r = run(1)
    expect(r.results[0].lost).toBeGreaterThan(700)
    expect(r.results[0].lost).toBeLessThan(1300)
  })
  it('loses nothing with a sync copy', () => expect(run(0).results[0].lost).toBe(0))
  it('fails a case only over its allowance', () => {
    expect(run(1, 0).accepted).toBe(false)
    expect(run(1, 5000).accepted).toBe(true)
  })
})
