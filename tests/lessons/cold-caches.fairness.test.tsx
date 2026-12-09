import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { coldCaches as L } from '../../src/lessons/cold-caches'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (coalesce: boolean, replica: boolean, bigDb = false) => ({ coalesce, replica, bigDb })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('cold caches', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('passes the smart fix ($80) and the brute-force bigger database ($300)', () => {
    checkOneCheapest(L, { minPassing: 3, minGap: 200 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(80)
    expect(ok.some(e => e.x.bigDb === true && e.x.coalesce === false && e.x.replica === false)).toBe(true)
  })
  it('fails a stampede without coalescing, even with a replica', () => {
    expect(hintFor(d(false, false))).toContain('same item')
    expect(hintFor(d(false, true))).toContain('same item')
  })
  it('fails a crash with coalescing alone', () => expect(hintFor(d(true, false))).toContain('different items'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(true, true), seed).accepted).toBe(true)
      expect(grade(L, d(false, false, true), seed).accepted).toBe(true)
      expect(grade(L, d(true, false), seed).accepted).toBe(false)
      expect(grade(L, d(false, true), seed).accepted).toBe(false)
    }
  })
})
