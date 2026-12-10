import { describe, it, expect } from 'vitest'
import { gradeAll } from '../../src/sim/runner'
import { firstServer } from '../../src/lessons/first-server'
import { caching } from '../../src/lessons/caching'
import type { Lesson } from '../../src/lessons/types'

/** The Build stage's "Run examples", for a lesson's starting design. */
const examples = (L: Lesson, seed: number) =>
  gradeAll({ mode: 'examples', cases: L.build.examples, topology: L.build.topology(L.build.start), seed, maxFailPct: L.submit.maxFailPct, maxMs: L.submit.maxMs }).results

describe('Build example runs', () => {
  it('first server: the starting Tiny server (250 req/s) fails the 300 req/s example on every seed', () => {
    for (let seed = 1; seed <= 6; seed++) expect(examples(firstServer, seed)[2].pass).toBe(false)
  })
  it('caching: with no cache, the 300 req/s database fails the 400 req/s example on every seed', () => {
    for (let seed = 1; seed <= 6; seed++) expect(examples(caching, seed)[2].pass).toBe(false)
  })
})
