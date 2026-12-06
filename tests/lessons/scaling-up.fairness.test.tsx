import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { scalingUp as L } from '../../src/lessons/scaling-up'
import { grade } from './fairness'
import { checkOneCheapest, passingDesigns } from './cheapest'
import { checkLessonShape } from './lesson-shape'

const d = (small: number, big: number, huge = 0, medium = 0) => ({ small, medium, big, huge })
const hintFor = (x: Record<string, number>) => {
  const r = grade(L, x)
  expect(r.accepted).toBe(false)
  return renderToStaticMarkup(<>{L.submit.hint(x, r.failedAt!, r.results[r.failedAt!])}</>)
}

describe('lesson 2: one server isn’t enough', () => {
  it('has a complete lesson shape', () => checkLessonShape(L))
  it('lets several designs pass, and one big server is the cheapest', () => {
    checkOneCheapest(L, { minPassing: 4, minGap: 100 })
    expect(passingDesigns(L).map(e => e.x)).toEqual([d(0, 1), d(0, 2), d(0, 3), d(0, 0, 1)])
  })
  it('fails one small or medium server with a capacity hint', () => {
    expect(hintFor(d(1, 0))).toContain('handles about')
    expect(hintFor(d(0, 0, 0, 1))).toContain('handles about')
  })
  it('fails extra servers without a load balancer with an idle hint', () => {
    expect(hintFor(d(1, 1))).toContain('sat idle')
    expect(hintFor(d(3, 0))).toContain('sat idle')
    expect(hintFor(d(0, 0, 0, 3))).toContain('sat idle')
  })
  it('keeps the verdicts across seeds', () => {
    for (let seed = 1; seed <= 15; seed++) {
      expect(grade(L, d(0, 1), seed).accepted).toBe(true)
      expect(grade(L, d(3, 0), seed).accepted).toBe(false)
      expect(grade(L, d(0, 0, 0, 1), seed).accepted).toBe(false)
    }
  })
})
