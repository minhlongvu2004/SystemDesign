import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readReplicas as L } from '../../src/lessons/read-replicas'
import { affordableDesigns, grade } from './fairness'
import { checkLessonShape } from './lesson-shape'

const d = (replicas: number, bigPrimary = false) => ({ replicas, bigPrimary })
const hintFor = (x: ReturnType<typeof d>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 9: read replicas', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('accepts only 3 replicas among affordable designs', () => {
    expect(affordableDesigns(L).filter(x => grade(L, x).accepted)).toEqual([d(3)])
  })
  it('fails no replicas with a primary hint', () => expect(hintFor(d(0))).toContain('primary'))
  it('fails a bigger primary alone', () => expect(grade(L, d(0, true)).accepted).toBe(false))
  it('fails 2 replicas with a reads hint', () => expect(hintFor(d(2))).toContain('reads per second'))
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      expect(grade(L, d(3), seed).accepted).toBe(true)
      expect(grade(L, d(2), seed).accepted).toBe(false)
    }
  })
  it('worksheet plan is the accepted design', () => expect(L.math.plan).toEqual(d(3)))
})
