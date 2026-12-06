import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { retries as L } from '../../src/lessons/retries'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (policy: 'none' | 'instant' | 'backoff' | 'budget', extra = 0) => ({ policy, extra })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 12: retries', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets many designs pass, and the free retry budget is the cheapest ($0)', () => {
    checkOneCheapest(L, { minPassing: 8, minGap: 100 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(0)
    expect(ok.filter(e => e.t === 0)).toHaveLength(1)
    // renting servers also works, for a monthly fee, with any retry rule that retries at all
    expect(ok.some(e => e.x.policy === 'instant' && e.x.extra === 1)).toBe(true)
    expect(ok.some(e => e.x.policy === 'none')).toBe(false)
  })
  it('fails no retries on the hiccup, even with extra servers', () => {
    expect(grade(L, d('none')).failedAt).toBe(1)
    expect(grade(L, d('none', 3)).failedAt).toBe(1)
    expect(hintFor(d('none'))).toContain('nobody tried again')
  })
  it('fails instant retries on the spike', () => {
    expect(grade(L, d('instant')).failedAt).toBe(2)
    expect(hintFor(d('instant'))).toContain('straight back')
  })
  it('fails backoff alone on the spike', () => {
    expect(grade(L, d('backoff')).failedAt).toBe(2)
    expect(hintFor(d('backoff'))).toContain('never caught up')
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d('budget'), seed).accepted).toBe(true)
      expect(grade(L, d('none'), seed).accepted).toBe(false)
      expect(grade(L, d('backoff'), seed).accepted).toBe(false)
      expect(grade(L, d('instant', 2), seed).accepted).toBe(true)
    }
  })
})
