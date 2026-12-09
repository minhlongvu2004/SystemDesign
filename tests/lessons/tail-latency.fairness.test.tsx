import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { tailLatency as L } from '../../src/lessons/tail-latency'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (big: number, small: number, eject: boolean) => ({ big, small, eject })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('tail latency', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('passes several mixes with ejection, and 7 small servers ($560) are the cheapest', () => {
    checkOneCheapest(L, { minPassing: 6, minGap: 40 })
    const ok = passingDesigns(L)
    expect(ok[0].t).toBe(560)
    expect(ok.every(e => e.x.eject === true)).toBe(true)
    expect(ok.some(e => e.x.big === 4 && e.x.small === 0)).toBe(true)
  })
  it('fails a slow server without ejection: the average looks fine, the p95 does not', () => {
    const r = grade(L, d(0, 8, false))
    expect(r.failedAt).toBe(1)
    expect(r.results[1].failPct).toBeLessThan(0.02)
    expect(r.results[1].ms!).toBeLessThan(200)
    expect(r.results[1].p95!).toBeGreaterThan(400)
    expect(hintFor(d(4, 0, false))).toContain('1 request in 4')
  })
  it('fails ejection without a spare', () => expect(hintFor(d(3, 0, true))).toContain('ejected Server A'))
  it('fails servers that run too close to full', () => expect(hintFor(d(0, 5, true))).toContain('queue'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(0, 7, true), seed).accepted).toBe(true)
      expect(grade(L, d(4, 0, true), seed).accepted).toBe(true)
      expect(grade(L, d(3, 0, true), seed).accepted).toBe(false)
      expect(grade(L, d(0, 8, false), seed).accepted).toBe(false)
    }
  })
})
