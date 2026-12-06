import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { autoscaling as L } from '../../src/lessons/autoscaling'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (always: number, auto: boolean, target: 'early' | 'relaxed' = 'early') => ({ always, auto, target })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}
const same = (a: Record<string, unknown>, b: Record<string, unknown>) => a.always === b.always && a.auto === b.auto && (!a.auto || a.target === b.target)

describe('lesson 11: autoscaling', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only 2 always-on servers with a 60% autoscaler among affordable designs', () => {
    const ok = affordableDesigns(L).filter(x => grade(L, x).accepted)
    expect(ok.length).toBeGreaterThan(0)
    expect(ok.every(x => same(x, d(2, true)))).toBe(true)
  })
  it('fails fixed servers with a nothing-adds-more hint', () => expect(hintFor(d(2, false))).toContain('nothing adds more'))
  it('fails the 90% rule with a headroom hint', () => expect(hintFor(d(2, true, 'relaxed'))).toContain('90% busy'))
  it('fails one always-on server with a start-of-case hint', () => expect(hintFor(d(1, true))).toContain('only 1 server was'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(2, true), seed).accepted).toBe(true)
      expect(grade(L, d(2, true, 'relaxed'), seed).accepted).toBe(false)
      expect(grade(L, d(1, true), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(2, true)))
})
