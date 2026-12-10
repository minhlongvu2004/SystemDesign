import { describe, it, expect } from 'vitest'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import { gradeAll } from '../../src/sim/runner'
import { NET_MS, WORK_S } from '../../src/sim/constants'
import type { ServerState, Topology } from '../../src/sim/types'
import { COLS, direct, server } from './helpers'

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1)

/** One steady 25 s case at `reqPerSec`, measured after a 3 s warm-up. */
function run(t: Topology, reqPerSec: number, seed: number) {
  const cases = [{ name: 'steady', desc: '', need: reqPerSec, dur: 25, from: 3, at: () => reqPerSec }]
  return gradeAll({ mode: 'submit', cases, topology: t, seed, maxFailPct: 1 }).results[0]
}
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

describe('engine fidelity: busy % and reply time mean the same on every part size', () => {
  it('a small and a big server at 50% busy answer in about the same time', () => {
    const small = avg(SEEDS.map(s => run(direct(server('a', 300)), 150, s).ms!))
    const big = avg(SEEDS.map(s => run(direct(server('a', 3000)), 1500, s).ms!))
    expect(Math.abs(small - big)).toBeLessThan(10)
  })

  it('a 300 req/s server at 70% busy fails under 0.5% on every seed', () => {
    for (const s of SEEDS) expect(run(direct(server('a', 300)), 210, s).failPct).toBeLessThan(0.005)
  })

  it('a 300 req/s server at 90% busy fails under 2% on every seed', () => {
    for (const s of SEEDS) expect(run(direct(server('a', 300)), 270, s).failPct).toBeLessThan(0.02)
  })

  it('a 300 req/s server at 130% busy still clearly fails', () => {
    for (const s of SEEDS) expect(run(direct(server('a', 300)), 390, s).failPct).toBeGreaterThan(0.15)
  })

  it('a web -> database chain at 30% busy adds one work time per hop', () => {
    const t: Topology = {
      colX: COLS,
      nodes: [
        { id: 'shop', kind: 'shoppers', col: 0, label: 'Shoppers', to: ['web'] },
        { id: 'web', kind: 'server', col: 1, label: 'Web', capacity: 1000, color: '#3b82f6', to: ['db'] },
        { id: 'db', kind: 'server', col: 2, label: 'DB', capacity: 1000, color: '#3b82f6' },
      ],
    }
    const ms = avg(SEEDS.map(s => run(t, 300, s).ms!))
    expect(Math.abs(ms - (NET_MS + 2 * WORK_S * 1000))).toBeLessThan(8)
  })
})

describe('engine fidelity: busy % shows the real load', () => {
  for (const [cap, load] of [[300, 0.7], [1000, 0.75], [3000, 0.5]] as const) {
    it(`a ${cap} req/s server at ${load * 100}% load shows about ${load * 100}% busy`, () => {
      const w = createWorld(direct(server('a', cap)), 4)
      setTraffic(w, cap * load)
      let sum = 0, n = 0
      for (let i = 0; i < 20 * 60; i++) { stepWorld(w); if (i > 3 * 60) { sum += (w.nodes.a as ServerState).util; n++ } }
      expect(Math.abs(sum / n - load)).toBeLessThan(0.05)
    })
  }
})

describe('engine fidelity: a part can have its own, slower work time', () => {
  it('a server with workS 0.15 adds 150 ms instead of the usual work time', () => {
    const t = direct({ ...server('a', 1000), workS: 0.15 })
    const ms = avg(SEEDS.map(s => run(t, 300, s).ms!))
    expect(Math.abs(ms - (NET_MS + 150))).toBeLessThan(8)
  })
})
