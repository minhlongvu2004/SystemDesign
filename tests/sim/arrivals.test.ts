import { describe, it, expect } from 'vitest'
import { createRng } from '../../src/sim/rng'
import { createWorld, setTraffic, stepWorld } from '../../src/sim/world'
import { STEP } from '../../src/sim/constants'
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
})
