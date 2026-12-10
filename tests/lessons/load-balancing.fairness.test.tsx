import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadBalancing as L } from '../../src/lessons/load-balancing'
import type { Design } from '../../src/lessons/types'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (small: number, big: number, lb: boolean, rule = 'rr', medium = 0): Design => ({ small, medium, big, lb, rule })

describe('lesson 3: load balancing is fair', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))

  it('lets many designs pass; four small servers behind a balancer are the cheapest, at $450', () => {
    // the three balancing rules cost the same, so ties are expected
    checkOneCheapest(L, { minPassing: 10, minGap: 0 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(450)
    expect(ok.filter(e => e.t === 450).every(e => e.x.small === 4 && e.x.lb === true)).toBe(true)
    // there are designs at several price points, so over-building is possible
    expect(new Set(ok.map(e => e.t)).size).toBeGreaterThanOrEqual(3)
  })

  it('accepts 4 small + load balancer with round robin and with least busy', () => {
    expect(grade(L, d(4, 0, true, 'rr')).accepted).toBe(true)
    expect(grade(L, d(4, 0, true, 'least')).accepted).toBe(true)
  })

  it('fails 3 small + load balancer when a server crashes at peak, with a hint about the lost server', () => {
    const x = d(3, 0, true), r = grade(L, x)
    expect(r.failedAt).toBe(4)
    expect(renderToStaticMarkup(<>{L.submit.hint(x, 4, r.results[4])}</>)).toContain('Without your biggest server')
  })

  it('fails 1 small + 1 big with round robin and hints at unequal shares', () => {
    const x = d(1, 1, true), r = grade(L, x)
    expect(r.accepted).toBe(false)
    expect(renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)).toContain('same share')
  })

  it('fails extra servers with no load balancer, and a single medium server', () => {
    expect(grade(L, d(4, 0, false)).accepted).toBe(false)
    expect(grade(L, d(0, 0, false, 'rr', 1)).accepted).toBe(false)
  })

  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(4, 0, true, 'rr'), seed).accepted).toBe(true)
      expect(grade(L, d(4, 0, true, 'least'), seed).accepted).toBe(true)
      expect(grade(L, d(3, 0, true, 'rr'), seed).accepted).toBe(false)
    }
  })
})
