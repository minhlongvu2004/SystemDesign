import { describe, it, expect } from 'vitest'
import { createWorld, stepWorld, setTraffic } from '../../src/sim/world'
import { direct, server } from './helpers'

const topo = () => direct(server('a', 1000))

describe('world', () => {
  it('creates no requests when traffic is 0', () => {
    const w = createWorld(topo(), 1)
    for (let i = 0; i < 120; i++) stepWorld(w)
    expect(w.dots.length).toBe(0)
  })
  it('does not reschedule arrivals when traffic is set to the same value', () => {
    const w = createWorld(topo(), 1)
    setTraffic(w, 500)
    const next = w.nextSpawn
    setTraffic(w, 500)
    expect(w.nextSpawn).toBe(next)
  })
  it('is deterministic for the same seed', () => {
    const run = () => {
      const w = createWorld(topo(), 42)
      setTraffic(w, 1500)
      for (let i = 0; i < 600; i++) stepWorld(w)
      return { counters: { ...w.counters }, dots: w.dots.length }
    }
    expect(run()).toEqual(run())
  })
})
