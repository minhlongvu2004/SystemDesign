import { describe, it, expect } from 'vitest'
import { startRun, stepRun, gradeAll, type TrafficCase, type RunOptions } from '../../src/sim/runner'
import type { ServerState } from '../../src/sim/types'
import { direct, balanced, server } from './helpers'

const flat = (name: string, v: number): TrafficCase => ({ name, desc: `${v} req/s`, need: v, dur: 5, from: 1, at: () => v })
const opts = (mode: 'examples' | 'submit'): RunOptions => ({
  mode, cases: [flat('Normal', 800), flat('Rush', 3000)], topology: direct(server('a', 1000)), seed: 3, maxFailPct: 0.02,
})

describe('runner', () => {
  it('submit stops at the first failing case', () => {
    const r = gradeAll(opts('submit'))
    expect(r.results.length).toBe(2)
    expect(r.results[0].pass).toBe(true)
    expect(r.results[1].pass).toBe(false)
    expect(r.failedAt).toBe(1)
    expect(r.accepted).toBe(false)
    expect(r.done).toBe(true)
  })

  it('examples always run every case', () => {
    const r = gradeAll({ ...opts('examples'), cases: [flat('Rush', 3000), flat('Normal', 800)] })
    expect(r.results.length).toBe(2)
    expect(r.accepted).toBe(false)
  })

  it('accepts a submit where every case passes', () => {
    const r = gradeAll({ ...opts('submit'), cases: [flat('Normal', 800)] })
    expect(r.accepted).toBe(true)
    expect(r.failedAt).toBeNull()
  })

  it('gives identical results every time', () => {
    expect(gradeAll(opts('submit')).results).toEqual(gradeAll(opts('submit')).results)
  })

  it('stepping by hand matches gradeAll', () => {
    const r = startRun(opts('submit'))
    while (!r.done) stepRun(r)
    expect(r.results).toEqual(gradeAll(opts('submit')).results)
  })

  it('killBiggestServer kills the largest alive server', () => {
    const r = startRun({
      mode: 'submit', seed: 1, maxFailPct: 0.02,
      topology: balanced('least', server('big', 3000), server('small', 1000)),
      cases: [{ ...flat('Crash', 1000), dur: 4, events: [{ at: 1.5, kind: 'killBiggestServer' }] }],
    })
    while (r.elapsed < 1.6) stepRun(r)
    expect((r.world.nodes.big as ServerState).alive).toBe(false)
    expect((r.world.nodes.small as ServerState).alive).toBe(true)
  })
})
