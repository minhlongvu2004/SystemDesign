import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { rateLimiting as L } from '../../src/lessons/rate-limiting'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (limiter: boolean, limit = 'balanced', extra = 0) => ({ limiter, limit, extra })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 5: rate limiting', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets many designs pass; a limiter alone ($50) is the cheapest, and looser limits only pass with extra servers', () => {
    checkOneCheapest(L, { minPassing: 8, minGap: 100 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(50)
    expect(ok.filter(e => e.t === 50).every(e => e.x.limiter === true && e.x.extra === 0)).toBe(true)
    expect(ok.some(e => e.x.limit === 'loose' && e.x.extra === 1)).toBe(true)
    expect(ok.some(e => e.x.limit === 'loose' && e.x.extra === 0)).toBe(false)
  })
  it('fails no limiter with a bot hint', () => expect(hintFor(d(false))).toContain('nothing stopped it'))
  it('fails a strict limit because real shoppers are turned away', () => expect(hintFor(d(true, 'strict'))).toContain('turned away'))
  it('fails a loose limit because a bot swarm gets in', () => expect(hintFor(d(true, 'loose'))).toContain('all got in'))
  it('fails extra servers without a limiter', () => expect(grade(L, d(false, 'balanced', 2)).accepted).toBe(false))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, d(true), seed).accepted).toBe(true)
      expect(grade(L, d(true, 'loose'), seed).accepted).toBe(false)
      expect(grade(L, d(true, 'relaxed'), seed).accepted).toBe(false)
      expect(grade(L, d(true, 'strict'), seed).accepted).toBe(false)
    }
  })
})
