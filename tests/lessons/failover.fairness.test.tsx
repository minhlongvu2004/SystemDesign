import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { failover as L } from '../../src/lessons/failover'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (servers: number, standbyLb: boolean, standbyDb: boolean) => ({ servers, standbyLb, standbyDb })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 6: when a server dies', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only 5 servers with both standbys', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d(5, true, true)])
  })
  it('fails 4 servers when two die in a row', () => expect(hintFor(d(4, true, true))).toContain('left'))
  it('fails without a standby load balancer', () => expect(hintFor(d(5, false, true))).toContain('nowhere else'))
  it('fails without a standby database', () => expect(hintFor(d(6, true, false))).toContain('database'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(5, true, true), seed).accepted).toBe(true)
      expect(grade(L, d(4, true, true), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(5, true, true)))
})
