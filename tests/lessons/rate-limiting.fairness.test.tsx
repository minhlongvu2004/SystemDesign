import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { rateLimiting as L } from '../../src/lessons/rate-limiting'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (limiter: boolean, limit = 'balanced', extra = 0) => ({ limiter, limit, extra })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 5: rate limiting', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only the balanced limit among affordable designs', () => {
    const ok = affordableDesigns(L).filter(x => grade(L, x).accepted)
    expect(ok.length).toBeGreaterThan(0)
    for (const x of ok) expect([x.limiter, x.limit, x.extra]).toEqual([true, 'balanced', 0])
  })
  it('fails no limiter with a bot hint', () => expect(hintFor(d(false))).toContain('nothing stopped it'))
  it('fails a strict limit because real shoppers are turned away', () => expect(hintFor(d(true, 'strict'))).toContain('turned away'))
  it('fails a loose limit because a bot swarm gets in', () => expect(hintFor(d(true, 'loose'))).toContain('all got in'))
  it('fails extra servers without a limiter', () => expect(grade(L, d(false, 'balanced', 1)).accepted).toBe(false))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, d(true), seed).accepted).toBe(true)
      expect(grade(L, d(true, 'loose'), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(true)))
})
