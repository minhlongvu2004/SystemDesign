import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { failover as L } from '../../src/lessons/failover'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (servers: number, standbyLb: boolean, standbyDb: boolean, medium = 0) => ({ servers, medium, standbyLb, standbyDb })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 6: when a server dies', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets five designs pass, and 5 small servers + both standbys ($700) are the cheapest', () => {
    checkOneCheapest(L, { minPassing: 5, minGap: 50 })
    expect(passingDesigns(L)[0].t).toBe(700)
    // every passing design has both standbys
    expect(passingDesigns(L).every(e => e.x.standbyLb === true && e.x.standbyDb === true)).toBe(true)
  })
  it('fails 4 small servers when two die in a row', () => expect(hintFor(d(4, true, true))).toContain('left'))
  it('fails when the two biggest servers are the ones that die', () => expect(hintFor(d(1, true, true, 2))).toContain('left'))
  it('fails without a standby load balancer', () => expect(hintFor(d(5, false, true))).toContain('nowhere else'))
  it('fails without a standby database', () => expect(hintFor(d(6, true, false))).toContain('database'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(5, true, true), seed).accepted).toBe(true)
      expect(grade(L, d(4, true, true), seed).accepted).toBe(false)
      expect(grade(L, d(6, true, false), seed).accepted).toBe(false)
    }
  })
})
