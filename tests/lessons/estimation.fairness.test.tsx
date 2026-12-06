import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { estimation as L } from '../../src/lessons/estimation'
import type { Design } from '../../src/lessons/types'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (servers: number, mid = 0, big = 0): Design => ({ servers, mid, big })
const hintFor = (x: Design) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 13: estimation', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets many designs pass, and 3 small servers ($240) are the cheapest, just ahead of one big server ($250)', () => {
    checkOneCheapest(L, { minPassing: 8, minGap: 5 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(240)
    expect(ok.map(e => e.t)).toContain(250)
  })
  it('fails 1 server with a capacity hint', () => expect(hintFor(d(1))).toContain('handles about'))
  it('fails capacity just short of the peak, mentioning the average trap', () => {
    expect(hintFor(d(2))).toContain('average')
    expect(hintFor(d(0, 1))).toContain('average')
    expect(hintFor(d(0, 1))).toContain('2,000')
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(3), seed).accepted).toBe(true)
      expect(grade(L, d(0, 0, 1), seed).accepted).toBe(true)
      expect(grade(L, d(2), seed).accepted).toBe(false)
      expect(grade(L, d(0, 1), seed).accepted).toBe(false)
    }
  })
})
