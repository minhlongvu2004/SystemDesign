import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { bulkheads as L } from '../../src/lessons/bulkheads'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (browse: number, checkout: number, split: 'shared' | 'bulkhead') => ({ browse, checkout, split })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('bulkheads', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('passes only with a bulkhead, and 4 browsing + 1 checkout server ($500) are the cheapest', () => {
    checkOneCheapest(L, { minPassing: 3, minGap: 100 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(500)
    expect(ok.every(e => e.x.split === 'bulkhead')).toBe(true)
  })
  it('fails a shared group in the spike: checkouts fail with browsing', () => {
    const r = grade(L, d(6, 0, 'shared'))
    expect(r.failedAt).toBe(1)
    expect(r.results[1].writeFailPct!).toBeGreaterThan(0.2)
    expect(hintFor(d(6, 0, 'shared'))).toContain('shared group')
  })
  it('fails too few browsing servers on a normal evening', () => expect(hintFor(d(3, 1, 'bulkhead'))).toContain('normal evening'))
  it('keeps checkouts safe in the spike behind a bulkhead, while browsing fails', () => {
    const r = grade(L, d(4, 1, 'bulkhead'))
    expect(r.results[1].failPct).toBeGreaterThan(0.3)
    expect(r.results[1].writeFailPct!).toBeLessThan(0.02)
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(4, 1, 'bulkhead'), seed).accepted).toBe(true)
      expect(grade(L, d(3, 1, 'bulkhead'), seed).accepted).toBe(false)
      expect(grade(L, d(6, 0, 'shared'), seed).accepted).toBe(false)
    }
  })
})
