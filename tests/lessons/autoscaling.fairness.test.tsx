import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { autoscaling as L } from '../../src/lessons/autoscaling'
import { designCost } from '../../src/lessons/designs'
import type { Design } from '../../src/lessons/types'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (always: number, auto: boolean, target = 't65'): Design => ({ always, auto, target })
const bill = L.submit.bill!

/** a design's monthly total if it passes every hidden case, otherwise null */
function total(x: Design, seed = L.submit.seed): number | null {
  const r = grade(L, x, seed)
  return r.accepted ? designCost(L.build.parts, x) + bill.extra(x, r.results) : null
}
const hintFor = (x: Design) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 11: autoscaling', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))

  it('lets several different designs pass the hidden cases and the budget', () => {
    const ok = affordableDesigns(L).filter(x => { const t = total(x); return t != null && t <= L.build.budget })
    expect(ok.length).toBeGreaterThanOrEqual(5)
    // different structures, not just different rules
    expect(new Set(ok.map(x => x.always)).size).toBeGreaterThanOrEqual(2)
    expect(new Set(ok.map(x => x.target)).size).toBeGreaterThanOrEqual(3)
  })

  it('has exactly one cheapest passing design, and the worksheet leads to it', () => {
    const priced = affordableDesigns(L)
      .map(x => ({ x, t: total(x) }))
      .filter((e): e is { x: Design; t: number } => e.t != null && e.t <= L.build.budget)
      .sort((a, b) => a.t - b.t)
    expect(priced[0].x).toEqual(L.submit.best)
    expect(L.math.plan).toEqual(L.submit.best)
    // clearly cheaper than the runner-up, not a coin flip
    expect(priced[1].t - priced[0].t).toBeGreaterThanOrEqual(3)
  })

  it('the rule the lesson used to teach (60%) still passes, but costs more than the best', () => {
    const t60 = total(d(2, true, 't60')), best = total(L.submit.best!)
    expect(t60).not.toBeNull()
    expect(t60!).toBeGreaterThan(best!)
  })

  it('an eager rule passes every case yet blows the budget on its usage bill', () => {
    const x = d(2, true, 't30'), r = grade(L, x)
    expect(r.accepted).toBe(true)
    expect(designCost(L.build.parts, x)).toBeLessThanOrEqual(L.build.budget)
    expect(designCost(L.build.parts, x) + bill.extra(x, r.results)).toBeGreaterThan(L.build.budget)
  })

  it('no autoscaler means no usage bill', () => expect(bill.extra(d(4, false), grade(L, d(4, false)).results)).toBe(0))

  it('fails the traps: too few always-on, fixed servers, and the late rule', () => {
    for (const x of [d(1, true), d(1, true, 't30'), d(2, false), d(3, false), d(2, true, 't85')]) expect(grade(L, x).accepted).toBe(false)
  })

  it('keeps the important verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(2, true, 't65'), seed).accepted).toBe(true)
      expect(grade(L, d(2, true, 't60'), seed).accepted).toBe(true)
      expect(grade(L, d(1, true), seed).accepted).toBe(false)
      expect(grade(L, d(2, false), seed).accepted).toBe(false)
      expect(grade(L, d(3, false), seed).accepted).toBe(false)
    }
    // the late rule fails nearly always (a rare lucky seed may slip through)
    let failed = 0
    for (let seed = 1; seed <= 12; seed++) if (!grade(L, d(2, true, 't85'), seed).accepted) failed++
    expect(failed).toBeGreaterThanOrEqual(10)
  })

  it('hints say what the rule actually had running', () => {
    expect(hintFor(d(2, false))).toContain('nothing adds more')
    expect(hintFor(d(1, true))).toContain('only 1 server was')
    const late = hintFor(d(2, true, 't85'))
    expect(late).toContain('2 running servers')
    expect(late).not.toContain('75')
  })

  it('worksheet answers are the ones the math needs', () => {
    const ids = L.math.rows.map(r => r.id)
    expect(ids).toEqual(['busy', 'need', 'rule', 'cost'])
    expect(L.math.rows[2].accept(65)).toBe(true)
    expect(L.math.rows[2].accept(60)).toBe(false)
    expect(L.math.rows[2].accept(85)).toBe(false)
  })
})
