import { describe, it, expect } from 'vitest'
import { createRng } from '../../src/sim/rng'

describe('createRng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng(7), b = createRng(7)
    const sa = [a.next(), a.next(), a.next(), a.next(), a.next()]
    const sb = [b.next(), b.next(), b.next(), b.next(), b.next()]
    expect(sa).toEqual(sb)
  })
  it('gives a different sequence for a different seed', () => {
    expect(createRng(7).next()).not.toBe(createRng(8).next())
  })
  it('stays within [0, 1)', () => {
    const r = createRng(123)
    for (let i = 0; i < 1000; i++) {
      const v = r.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})
