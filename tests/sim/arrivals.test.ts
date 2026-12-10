import { describe, it, expect } from 'vitest'
import { createRng } from '../../src/sim/rng'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import { REQ_PER_DOT, STEP } from '../../src/sim/constants'
import { gradeAll } from '../../src/sim/runner'
import { burst } from '../../src/lessons/shop'
import { direct, server } from './helpers'

/** Steps a world for `secs` and returns the time of every shopper dot spawned (one spawn moves nextSpawn on). */
function spawnTimes(w: ReturnType<typeof createWorld>, secs: number): number[] {
  const out: number[] = []
  const steps = Math.round(secs / STEP)
  for (let i = 0; i < steps; i++) {
    const before = w.nextSpawn
    stepWorld(w)
    if (w.nextSpawn !== before) out.push(w.now)
  }
  return out
}

describe('dot arrivals', () => {
  it('gamma(50, rate) has the mean and roughness of 50 Poisson requests', () => {
    const rng = createRng(7)
    const xs = Array.from({ length: 5000 }, () => rng.gamma(50, 1000))
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length)
    expect(Math.abs(mean - 0.05) / 0.05).toBeLessThan(0.02)
    expect(sd / mean).toBeGreaterThan(0.12)
    expect(sd / mean).toBeLessThan(0.16)
  })

  it('a steady 2,000 req/s spawns the right number of dots, evenly across seconds', () => {
    const w = createWorld(direct(server('a', 100000)), 3)
    setTraffic(w, 2000)
    const t = spawnTimes(w, 20)
    expect(Math.abs(t.length - 800) / 800).toBeLessThan(0.03)
    const perSec = Array.from({ length: 20 }, (_, s) => t.filter(x => x > s && x <= s + 1).length)
    const m = perSec.reduce((a, b) => a + b, 0) / perSec.length
    const sd = Math.sqrt(perSec.reduce((a, b) => a + (b - m) ** 2, 0) / perSec.length)
    expect(sd).toBeLessThan(3) // a Poisson stream of dots would be about 6.3
  })

  it('a traffic change starts the new rate at once, not after a long quiet gap', () => {
    const w = createWorld(direct(server('a', 100000)), 5)
    setTraffic(w, 100)
    spawnTimes(w, 5)
    setTraffic(w, 2000)
    const t = spawnTimes(w, 5)
    expect(Math.abs(t.length - 200) / 200).toBeLessThan(0.1)
  })

  it('traffic that changes every frame still arrives at its average rate (a wave)', () => {
    const w = createWorld(direct(server('a', 100000)), 2)
    let expected = 0, dots = 0
    for (let i = 0; i < 10 * 60; i++) {
      const rate = 1000 * (1 + 0.5 * Math.sin(w.now * 2)) + (i % 2) // the +1 req/s wiggle changes the rate every single frame
      setTraffic(w, rate)
      expected += rate * STEP / 50
      const before = w.nextSpawn
      stepWorld(w)
      if (w.nextSpawn !== before) dots++
    }
    expect(Math.abs(dots - expected) / expected).toBeLessThan(0.1)
  })

  it('a ramp from 0 to 2,000 req/s delivers what it promises', () => {
    const w = createWorld(direct(server('a', 100000)), 3)
    let expected = 0, dots = 0
    for (let i = 0; i < 10 * 60; i++) {
      const rate = Math.min(2000, 200 * w.now)
      setTraffic(w, rate)
      expected += rate * STEP / 50
      const before = w.nextSpawn
      stepWorld(w)
      if (w.nextSpawn !== before) dots++
    }
    expect(Math.abs(dots - expected) / expected).toBeLessThan(0.1)
  })

  it('a graded burst() case serves about the traffic it asks for', () => {
    const cases = [{ name: 'burst', desc: '', need: 2400, dur: 12, from: 2, at: (t: number) => 2400 * burst(t) }]
    for (const seed of [1, 2, 3]) {
      const r = gradeAll({ mode: 'submit', cases, topology: direct(server('a', 100000)), seed, maxFailPct: 1 }).results[0]
      const reqPerSec = (r.served * REQ_PER_DOT) / 10
      expect(Math.abs(reqPerSec - 2400) / 2400).toBeLessThan(0.08)
    }
  })
})
